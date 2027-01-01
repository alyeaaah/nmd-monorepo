#!/usr/bin/env python3
"""Host-owned, fixed-function NMDC staging receiver. Never install from CI."""
import base64
import binascii
import fcntl
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path("/opt/nmdc-staging-deploy")
PROJECT = "nmdc-staging"
CONTAINER = "nmdc-backend-staging"
HOSTNAME = None
POOLER = None
REF = None
CA = "/run/nmdc/supabase-ca.crt"
OPERATOR_DIR = None
MIGRATION_SECRETS = None
OPERATOR_IMAGE = None
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")
MAX_COMPRESSED = 512 * 1024 * 1024
MAX_UNCOMPRESSED = 1536 * 1024 * 1024
MAX_B64 = 48000
KEYS = {
    "NODE_ENV", "PORT", "CORS_ORIGINS", "DATABASE_URL", "DB_POOL_MAX", "DB_SSL",
    "JWT_SECRET", "JWT_EXPIRES_IN", "SESSION_COOKIE_DOMAIN", "GOOGLE_CLIENT_ID",
    "PUBLIC_SITE_URL", "REVALIDATE_SECRET", "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE",
    "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM", "CONTACT_DELIVERY_ENABLED",
    "CONTACT_NEWSROOM_EMAIL", "CRON_SECRET", "CAPTCHA_ENABLED", "CAPTCHA_SECRET_KEY",
    "CAPTCHA_MIN_SCORE", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
    "CLOUDINARY_URL", "CLOUDINARY_UPLOAD_FOLDER", "MEDIA_MAX_BYTES",
    "AI_DRAFT_ENABLED", "AI_DRAFT_PROVIDER_APPROVED", "AI_DRAFT_PROVIDER",
    "AI_DRAFT_REQUEST_HASH_SECRET", "AI_DRAFT_MONTHLY_BUDGET_MICROS",
    "AI_DRAFT_REQUESTS_PER_MINUTE", "AI_DRAFT_MODEL", "AI_DRAFT_TIMEOUT_MS",
    "AI_DRAFT_MAX_INPUT_BYTES", "AI_DRAFT_MAX_OUTPUT_BYTES", "AI_DRAFT_MAX_OUTPUT_TOKENS",
    "REVALIDATE_UPSTREAM_URL", "REVALIDATE_VERCEL_BYPASS_SECRET",
}
class Rejected(Exception):
    pass

def require(ok, message):
    if not ok:
        raise Rejected(message)

def load_target():
    global HOSTNAME, POOLER, REF, OPERATOR_DIR, MIGRATION_SECRETS, OPERATOR_IMAGE
    path = ROOT / "target.json"
    require(path.is_file() and not path.is_symlink(), "missing private host target")
    st = path.stat()
    require(st.st_uid == 0 and st.st_mode & 0o077 == 0, "target must be root-owned and private")
    config = json.loads(path.read_bytes())
    require(set(config) == {"hostname","pooler","project_ref","operator_dir","migration_secrets","operator_image"}, "invalid host target")
    HOSTNAME, POOLER, REF = config["hostname"], config["pooler"], config["project_ref"]
    OPERATOR_DIR, MIGRATION_SECRETS, OPERATOR_IMAGE = config["operator_dir"],config["migration_secrets"],config["operator_image"]
    require(re.fullmatch(r"[A-Za-z0-9.-]+",HOSTNAME) and re.fullmatch(r"[A-Za-z0-9.-]+\.pooler\.supabase\.com",POOLER) and re.fullmatch(r"[a-z0-9]+",REF), "invalid staged target identity")
    require(Path(OPERATOR_DIR).is_absolute() and Path(MIGRATION_SECRETS).is_absolute() and re.fullmatch(r"nmdc-migration-operator:[A-Za-z0-9_.-]+",OPERATOR_IMAGE), "invalid trusted operator target")

def line(stream, limit):
    value = stream.readline(limit + 2)
    require(value.endswith(b"\n") and len(value) <= limit + 1, "invalid payload header")
    return value[:-1]

def decode_env(encoded):
    require(0 < len(encoded) <= MAX_B64, "invalid environment length")
    try:
        raw = base64.b64decode(encoded, validate=True)
        text = raw.decode("utf-8", errors="strict")
    except (binascii.Error, UnicodeError):
        raise Rejected("invalid base64 or UTF-8") from None
    require(not any(ord(ch) < 32 and ch not in "\r\n" or ord(ch) == 127 for ch in text), "control character in env")
    values = {}
    for row in text.splitlines():
        if not row.strip() or row.lstrip().startswith("#"):
            continue
        require("=" in row, "environment must be KEY=VALUE lines")
        key, value = row.split("=", 1)
        require(key in KEYS and key not in values, "unknown/duplicate environment key")
        require(not any(ord(ch) < 32 or ord(ch) == 127 for ch in value), "control character in value")
        require(not value.startswith(("'", '"')), "raw values only; remove dotenv quotes")
        values[key] = value
    require("\x00" not in text and bool(values), "invalid environment")
    require(values.get("PORT") == "4000", "staging port must be 4000")
    require(values.get("NODE_ENV") in ("test", "production"), "invalid staging mode")
    require(values.get("PUBLIC_SITE_URL") == "https://staging.nmdc-feed.id", "wrong public site")
    require(values.get("CORS_ORIGINS") == "https://staging.nmdc-feed.id", "wrong staging origin")
    require(values.get("DB_SSL") == "true", "TLS required")
    require(values.get("DB_POOL_MAX") in ("1", "2", "3"), "stage DB pool must be small")
    require(len(values.get("JWT_SECRET", "")) >= 32 and len(values.get("REVALIDATE_SECRET", "")) >= 32, "missing long staging secrets")
    # Optional, paired, staging-only Vercel cache handshake. Accept no
    # arbitrary upstream or alternate credentials; do not include values in errors.
    if "REVALIDATE_UPSTREAM_URL" in values or "REVALIDATE_VERCEL_BYPASS_SECRET" in values:
        require(values.get("REVALIDATE_UPSTREAM_URL") == "https://nmdc-staging-public.vercel.app",
                "wrong staging revalidation upstream")
        require(re.fullmatch(r"[A-Za-z0-9_-]{32,128}", values.get("REVALIDATE_VERCEL_BYPASS_SECRET", "")) is not None,
                "invalid protected revalidation credential")
    require(values.get("AI_DRAFT_ENABLED") == "false" and values.get("AI_DRAFT_PROVIDER_APPROVED") == "false", "AI must remain disabled")
    require(values.get("CONTACT_DELIVERY_ENABLED") == "false", "contact delivery must remain disabled")
    require("AI_DRAFT_OPENAI_API_KEY" not in values, "AI credential forbidden")
    try:
        u = urllib.parse.urlsplit(values.get("DATABASE_URL", ""))
        q = urllib.parse.parse_qs(u.query, strict_parsing=True)
        require(u.scheme == "postgresql" and u.hostname == POOLER and u.port == 5432 and u.path == "/postgres", "wrong staging DB target")
        require(u.username == f"app_role.{REF}" and bool(u.password) and not u.fragment, "wrong staging DB role")
        require(q.get("sslmode") == ["verify-full"] and q.get("sslrootcert") == [CA], "verified DB TLS required")
        require(set(q) <= {"sslmode", "sslrootcert", "connect_timeout"}, "unsafe DB URL option")
    except ValueError:
        raise Rejected("invalid DB connection URL") from None
    if values["NODE_ENV"] == "production":
        require(values.get("CAPTCHA_ENABLED") == "true" and bool(values.get("CAPTCHA_SECRET_KEY")), "production-like CAPTCHA required")
        require(all(values.get(k) for k in ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM")), "missing staging SMTP setup")
        require("fixture" not in values.get("CLOUDINARY_URL", "").lower(), "fixture media configuration forbidden in production-like mode")
    require(bool(values.get("CLOUDINARY_URL")), "media configuration required")
    # Canonical raw env: no expansion, comments or execution; values remain secret.
    return ("\n".join(f"{key}={value}" for key, value in values.items()) + "\n").encode()

def receive(stream, temp_dir):
    require(line(stream, 30) == b"NMDC-STAGING-V1", "unknown protocol")
    sha = line(stream, 40).decode("ascii")
    require(SHA.fullmatch(sha), "invalid commit")
    size_text = line(stream, 12)
    require(size_text.isdigit(), "invalid archive size")
    size = int(size_text)
    require(0 < size <= MAX_COMPRESSED, "archive too large")
    digest = line(stream, 64).decode("ascii")
    require(DIGEST.fullmatch(digest), "invalid archive checksum")
    env = decode_env(line(stream, MAX_B64))
    archive = temp_dir / "image.gz"
    hashed = hashlib.sha256()
    with archive.open("xb") as target:
        remaining = size
        while remaining:
            data = stream.read(min(1024 * 1024, remaining))
            require(data, "incomplete image")
            target.write(data)
            hashed.update(data)
            remaining -= len(data)
    require(stream.read(1) == b"", "unexpected trailing input")
    require(hashed.hexdigest() == digest, "image checksum mismatch")
    tar_path = temp_dir / "image.tar"
    unpacked = 0
    try:
        with gzip.open(archive, "rb") as src, tar_path.open("xb") as dst:
            for data in iter(lambda: src.read(1024 * 1024), b""):
                unpacked += len(data)
                require(unpacked <= MAX_UNCOMPRESSED, "unpacked image too large")
                dst.write(data)
        with tarfile.open(tar_path, "r:") as tar:
            members = tar.getmembers()
            require(all(not Path(x.name).is_absolute() and ".." not in Path(x.name).parts and (x.isfile() or x.isdir()) for x in members), "unsafe image tar")
            matches = [x for x in members if x.name == "manifest.json"]
            require(len(matches) == 1 and matches[0].size < 65536, "invalid image manifest")
            manifest = json.load(tar.extractfile(matches[0]))
            require(len(manifest) == 1 and manifest[0].get("RepoTags") == [f"nmdc-backend:{sha}"], "unexpected image tag")
            config_name = manifest[0].get("Config")
            configs = [x for x in members if x.name == config_name]
            require(len(configs) == 1 and configs[0].isfile() and configs[0].size < 2 * 1024 * 1024,
                    "invalid image config")
            config_id = "sha256:" + hashlib.sha256(tar.extractfile(configs[0]).read()).hexdigest()
            # Docker classic stores identify the image config. Containerd
            # stores can identify the manifest or a BuildKit OCI index with a
            # single runnable platform and its non-runnable attestations.
            image_ids = {config_id}
            image_types = {"application/vnd.oci.image.manifest.v1+json",
                           "application/vnd.docker.distribution.manifest.v2+json"}
            index_types = {"application/vnd.oci.image.index.v1+json",
                           "application/vnd.docker.distribution.manifest.list.v2+json"}
            def descriptor_blob(desc):
                identity = desc.get("digest", "")
                require(re.fullmatch(r"sha256:[0-9a-f]{64}", identity), "invalid OCI descriptor digest")
                blobs = [x for x in members if x.name == "blobs/sha256/" + identity.split(":")[1]]
                require(len(blobs) == 1 and blobs[0].isfile() and blobs[0].size == desc.get("size") and blobs[0].size < 2*1024*1024, "OCI descriptor blob missing")
                blob = tar.extractfile(blobs[0]).read()
                require("sha256:" + hashlib.sha256(blob).hexdigest() == identity, "OCI descriptor digest mismatch")
                return identity, json.loads(blob)
            indexes = [x for x in members if x.name == "index.json"]
            if indexes:
                require(len(indexes) == 1 and indexes[0].isfile() and indexes[0].size < 65536, "invalid OCI index")
                index = json.load(tar.extractfile(indexes[0]))
                descriptors = index.get("manifests", [])
                require(len(descriptors) == 1, "exactly one tagged image required")
                desc = descriptors[0]
                annotations = desc.get("annotations", {})
                ref = annotations.get("org.opencontainers.image.ref.name","")
                name = annotations.get("io.containerd.image.name","")
                require(ref in (sha, f"nmdc-backend:{sha}") or name in (f"nmdc-backend:{sha}",f"docker.io/library/nmdc-backend:{sha}"), "OCI tag mismatch")
                outer_id, outer = descriptor_blob(desc)
                if desc.get("mediaType") in image_types:
                    require(outer.get("config", {}).get("digest") == config_id, "OCI manifest and config mismatch")
                    image_ids.add(outer_id)
                elif desc.get("mediaType") in index_types:
                    nested = outer.get("manifests", [])
                    require(1 <= len(nested) <= 8, "invalid nested image index")
                    candidates = []
                    extras = []
                    for entry in nested:
                        require(entry.get("mediaType") in image_types, "unsupported nested manifest type")
                        mid, contents = descriptor_blob(entry)
                        if contents.get("config", {}).get("digest") == config_id:
                            platform = entry.get("platform", {})
                            require(platform.get("os") == "linux" and platform.get("architecture") == "amd64", "runnable manifest not linux/amd64")
                            candidates.append(mid)
                        else:
                            extras.append(entry)
                    require(len(candidates) == 1, "exactly one runnable image must match config")
                    runnable = candidates[0]
                    for entry in extras:
                        annotation = entry.get("annotations", {})
                        platform = entry.get("platform", {})
                        require(annotation.get("vnd.docker.reference.type") == "attestation-manifest"
                            and annotation.get("vnd.docker.reference.digest") == runnable
                            and platform.get("os") == "unknown" and platform.get("architecture") == "unknown",
                            "unrelated or runnable extra manifest forbidden")
                    image_ids.update({outer_id, runnable})
                else:
                    raise Rejected("unsupported image manifest type")
    except (OSError, tarfile.TarError, ValueError, EOFError):
        raise Rejected("invalid image archive") from None
    return sha, env, tar_path, image_ids

def command(args, *, data=None, timeout=120):
    result = subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
    # Never forward tool stderr (it might include unmasked environment values).
    require(result.returncode == 0, f"command failed: {args[0]} {args[1] if len(args)>1 else ''}")
    return result.stdout

def docker(*args, **kwargs):
    return command(["/usr/bin/docker", *args], **kwargs)

def current_ledger():
    # A pre-installed operator image, not the candidate image, reads the ledger
    # with the migration login in an explicitly read-only database transaction.
    script = r"""
const fs=require('fs'), {Client}=require('pg');
const pw=fs.readFileSync('/run/nmdc/db-migration-password','utf8').trim();
const c=new Client({connectionString:'postgresql://migration_role.'+process.env.NMDC_DB_REF+':'+encodeURIComponent(pw)+'@'+process.env.NMDC_DB_HOST+':5432/postgres?sslmode=verify-full&sslrootcert=/run/nmdc/supabase-ca.crt',connectionTimeoutMillis:10000});
(async()=>{try{await c.connect();if(!c.connection.stream.encrypted||!c.connection.stream.authorized)throw Error('TLS');await c.query('BEGIN READ ONLY');const {rows}=await c.query('SELECT migration_name,checksum,finished_at IS NOT NULL AS finished,rolled_back_at IS NOT NULL AS rolled_back FROM public._prisma_migrations ORDER BY migration_name');if(rows.some(r=>!r.finished||r.rolled_back))throw Error('ledger');console.log(JSON.stringify(rows.map(({migration_name,checksum})=>({migration_name,checksum}))));await c.query('ROLLBACK');}finally{await c.end()}})().catch(()=>{process.exitCode=1});
"""
    result = docker("run", "--rm", "-i", "--memory", "256m", "--cpus", ".5",
        "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--user", "1000:1000",
        "--mount", f"type=bind,src={OPERATOR_DIR},dst=/operator,readonly",
        "--mount", f"type=bind,src={MIGRATION_SECRETS}/db-migration-password,dst=/run/nmdc/db-migration-password,readonly",
        "--mount", f"type=bind,src={MIGRATION_SECRETS}/supabase-ca.crt,dst={CA},readonly",
        "-e", f"NMDC_DB_REF={REF}", "-e", f"NMDC_DB_HOST={POOLER}",
        "--workdir", "/operator", "--entrypoint", "node", OPERATOR_IMAGE, "-",
        data=script.encode(), timeout=40)
    return json.loads(result)

def read_manifest(image, temp_dir):
    # Inspect image without starting it. Candidate code never receives owner credentials.
    cid = docker("create", "--network", "none", image).decode().strip()
    try:
        dest = temp_dir / "migrations.json"
        docker("cp", f"{cid}:/app/migrations-manifest.json", str(dest))
        require(dest.is_file() and not dest.is_symlink() and dest.stat().st_size < 65536, "invalid migration manifest file")
        m = json.loads(dest.read_bytes())
        require(isinstance(m, list) and m and all(
            isinstance(x, dict) and set(x) == {"migration_name", "checksum"}
            and re.fullmatch(r"[0-9]{14}_[a-zA-Z0-9_]+", x["migration_name"])
            and DIGEST.fullmatch(x["checksum"]) for x in m), "invalid migration manifest")
        return m
    finally:
        docker("rm", "-v", cid)

def atomic_write(path, data):
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".deploy-")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

def inspect_container():
    return json.loads(docker("inspect", CONTAINER))[0]

def compose_up():
    docker("compose", "-p", PROJECT, "-f", str(ROOT / "compose.yaml"),
           "--env-file", str(ROOT / "image.env"), "up", "-d", "--no-build", "--no-deps",
           "--force-recreate", "backend", timeout=150)

def check_local(expected_image_id):
    for _ in range(45):
        try:
            c = inspect_container()
            if c["Image"] == expected_image_id and c["State"]["Health"]["Status"] == "healthy":
                for route in ("/health", "/api/v1/public/catalog-settings"):
                    with urllib.request.urlopen("http://127.0.0.1:4000" + route, timeout=4) as response:
                        require(response.status == 200, "backend route health failed")
                return
        except Exception:
            pass
        time.sleep(2)
    raise Rejected("candidate health/database check timed out")

def deploy(sha, env, tar_path, image_ids, temp_dir):
    image = f"nmdc-backend:{sha}"
    # Re-running the same SHA can replace env but must never change its immutable image.
    present = subprocess.run(["/usr/bin/docker","image","inspect",image],
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=15)
    if present.returncode == 0:
        require(json.loads(present.stdout)[0]["Id"] in image_ids, "existing commit tag differs; refuse overwrite")
    else:
        docker("load", "-i", str(tar_path), timeout=240)
    data = json.loads(docker("image", "inspect", image))[0]
    require(data["Id"] in image_ids, "image identity checksum mismatch")
    require(data["Config"]["Labels"].get("org.opencontainers.image.revision") == sha, "image revision mismatch")
    require(data["Architecture"] == "amd64" and data["Config"]["User"] in ("node", "1000"), "wrong architecture or runtime user")
    require(read_manifest(image, temp_dir) == current_ledger(), "schema migration ledger differs; run guarded migration first")
    old = inspect_container()
    old_id = old["Image"]
    old_tag = old["Config"]["Image"]
    require(re.fullmatch(r"nmdc-backend:[0-9a-f]{7,40}", old_tag), "unknown existing backend image")
    require(json.loads(docker("image", "inspect", old_tag))[0]["Id"] == old_id, "rollback image tag changed")
    old_env = (ROOT / "runtime.env").read_bytes()
    old_pointer = (ROOT / "image.env").read_bytes()
    require(old_pointer == f"NMDC_IMAGE={old_tag}\n".encode(), "rollback configuration differs from running image")
    atomic_write(ROOT / "rollback.env", old_env)
    atomic_write(ROOT / "rollback-image.env", old_pointer)
    try:
        atomic_write(ROOT / "runtime.env", env)
        atomic_write(ROOT / "image.env", f"NMDC_IMAGE={image}\n".encode())
        compose_up()
        check_local(data["Id"])
        print(f"NMDC staging deployed and verified: {sha}")
    except Exception:
        atomic_write(ROOT / "runtime.env", old_env)
        atomic_write(ROOT / "image.env", old_pointer)
        try:
            compose_up()
            check_local(old_id)
            print("Candidate failed; previous image and private environment restored.", file=sys.stderr)
        except Exception:
            print("Candidate and rollback failed; operator attention required.", file=sys.stderr)
        raise Rejected("deployment did not succeed") from None

def main():
    try:
        require(os.geteuid() == 0, "receiver needs fixed sudo entry point")
        load_target()
        require(Path("/etc/hostname").read_text().strip() == HOSTNAME, "wrong host")
        require(shutil.disk_usage(ROOT).free > 3 * 1024**3, "insufficient stage disk space")
        os.umask(0o077)
        with (ROOT / "deploy.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with tempfile.TemporaryDirectory(dir=ROOT, prefix="payload-") as work:
                sha, env, archive, image_ids = receive(sys.stdin.buffer, Path(work))
                deploy(sha, env, archive, image_ids, Path(work))
    except Rejected as e:
        print(f"NMDC deploy blocked: {e}", file=sys.stderr)
        return 1
    except Exception:
        print("NMDC deploy failed safely; check host operator logs.", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
