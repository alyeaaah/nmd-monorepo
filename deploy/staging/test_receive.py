import base64
import gzip
import hashlib
import io
import json
import tempfile
import unittest
import tarfile
from pathlib import Path
from unittest.mock import patch
import receive
receive.REF = "fixtureproject"
receive.POOLER = "fixture.pooler.supabase.com"

SHA = "a" * 40
ENV = {
    "NODE_ENV":"test","PORT":"4000","DB_SSL":"true","DB_POOL_MAX":"2",
    "DATABASE_URL":f"postgresql://app_role.{receive.REF}:fixture@{receive.POOLER}:5432/postgres?sslmode=verify-full&sslrootcert={receive.CA}&connect_timeout=10",
    "JWT_SECRET":"x"*48,"REVALIDATE_SECRET":"y"*48,
    "PUBLIC_SITE_URL":"https://staging.nmdc-feed.id",
    "CORS_ORIGINS":"https://staging.nmdc-feed.id","CLOUDINARY_URL":"cloudinary://fixture:fixture@fixture",
    "CAPTCHA_ENABLED":"false","AI_DRAFT_ENABLED":"false","AI_DRAFT_PROVIDER_APPROVED":"false",
    "CONTACT_DELIVERY_ENABLED":"false",
}

def encoded(env=None, extra=""):
    text = "\n".join(f"{k}={v}" for k,v in (env or ENV).items())+"\n"+extra
    return base64.b64encode(text.encode())

def archive(tags=None, attack=False, oci=False, wrong_config=False, nested=False, unrelated=False):
    b=io.BytesIO()
    with tarfile.open(fileobj=b,mode="w") as t:
        config=b'{"config":{"User":"node"}}'
        for name,data in [("manifest.json",json.dumps([{"Config":"config.json","RepoTags":tags or [f"nmdc-backend:{SHA}"]}]).encode()),("config.json",config)]:
            f=tarfile.TarInfo(name);f.size=len(data);t.addfile(f,io.BytesIO(data))
        if oci:
            digest="sha256:"+hashlib.sha256(config).hexdigest()
            blob=json.dumps({"config":{"digest":("sha256:"+"f"*64 if wrong_config else digest)}}).encode()
            md=hashlib.sha256(blob).hexdigest()
            blobs=[("blobs/sha256/"+md,blob)]
            desc={"digest":"sha256:"+md,"size":len(blob),"mediaType":"application/vnd.oci.image.manifest.v1+json"}
            if nested:
                runnable={**desc,"platform":{"os":"linux","architecture":"amd64"}}
                attestation_blob=json.dumps({"config":{"digest":"sha256:"+"f"*64}}).encode()
                attd=hashlib.sha256(attestation_blob).hexdigest()
                attestation={"digest":"sha256:"+attd,"size":len(attestation_blob),"mediaType":"application/vnd.oci.image.manifest.v1+json","platform":{"os":"unknown","architecture":"unknown"},"annotations":{"vnd.docker.reference.type":"attestation-manifest","vnd.docker.reference.digest":("sha256:"+"e"*64 if unrelated else "sha256:"+md)}}
                nested_blob=json.dumps({"manifests":[runnable,attestation]}).encode()
                nested_md=hashlib.sha256(nested_blob).hexdigest()
                blobs.extend([("blobs/sha256/"+attd,attestation_blob),("blobs/sha256/"+nested_md,nested_blob)])
                desc={"digest":"sha256:"+nested_md,"size":len(nested_blob),"mediaType":"application/vnd.oci.image.index.v1+json"}
            desc["annotations"]={"org.opencontainers.image.ref.name":SHA}
            idx=json.dumps({"manifests":[desc]}).encode()
            for name,data in [("index.json",idx),*blobs]:
                f=tarfile.TarInfo(name);f.size=len(data);t.addfile(f,io.BytesIO(data))
        if attack:
            f=tarfile.TarInfo("../escape");f.size=1;t.addfile(f,io.BytesIO(b"x"))
    return gzip.compress(b.getvalue()),"sha256:"+hashlib.sha256(config).hexdigest()

def payload(image,env=None,sha=SHA,digest=None,extra=b""):
    return b"NMDC-STAGING-V1\n"+sha.encode()+b"\n"+str(len(image)).encode()+b"\n"+(digest or hashlib.sha256(image).hexdigest()).encode()+b"\n"+(env or encoded())+b"\n"+image+extra

class ProtocolTest(unittest.TestCase):
    def parse(self,data):
        with tempfile.TemporaryDirectory() as d:
            return receive.receive(io.BytesIO(data),Path(d))
    def test_happy(self):
        a,id_=archive()
        sha,env,_,config=self.parse(payload(a))
        self.assertEqual(sha,SHA)
        self.assertEqual(config,{id_})
        self.assertIn(b"AI_DRAFT_ENABLED=false",env)
    def test_oci_manifest_identity(self):
        a,id_=archive(oci=True)
        _,_,_,ids=self.parse(payload(a))
        self.assertIn(id_,ids)
        self.assertEqual(len(ids),2)
        invalid,_=archive(oci=True,wrong_config=True)
        with self.assertRaises(receive.Rejected): self.parse(payload(invalid))
    def test_buildkit_index_attestation(self):
        a,id_=archive(oci=True,nested=True)
        _,_,_,ids=self.parse(payload(a))
        self.assertIn(id_,ids)
        self.assertEqual(len(ids),3)
        bad,_=archive(oci=True,nested=True,unrelated=True)
        with self.assertRaises(receive.Rejected): self.parse(payload(bad))
    def test_bad_checksum(self):
        a,_=archive()
        with self.assertRaises(receive.Rejected): self.parse(payload(a,digest="b"*64))
    def test_truncated_and_trailing(self):
        a,_=archive()
        for p in (payload(a)[:-8],payload(a,extra=b"x")):
            with self.assertRaises(receive.Rejected): self.parse(p)
    def test_bad_tag_and_path(self):
        for a,_ in (archive(tags=["mysql:latest"]),archive(attack=True)):
            with self.assertRaises(receive.Rejected): self.parse(payload(a))
    def test_bad_env(self):
        for d in [
          {"DATABASE_URL":ENV["DATABASE_URL"].replace(receive.REF,"wrong")},
          {"DATABASE_URL":ENV["DATABASE_URL"].replace("app_role.","postgres.")},
          {"DATABASE_URL":ENV["DATABASE_URL"].replace("verify-full","no-verify")},
          {"AI_DRAFT_ENABLED":"true"},{"PORT":"3000"},{"NODE_ENV":"production"},
          {"CONTACT_DELIVERY_ENABLED":"true"},{"LD_PRELOAD":"evil"},{"DIRECT_URL":"postgresql://other"},
        ]:
            with self.subTest(d=d):
                with self.assertRaises(receive.Rejected): receive.decode_env(encoded({**ENV,**d}))
        for v in [b"invalid@",encoded(extra="JWT_SECRET=another"),encoded(extra="NODE_OPTIONS=evil")]:
            with self.assertRaises(receive.Rejected): receive.decode_env(v)
    def test_protected_revalidation_optional_and_exact_pair(self):
        url = "https://nmdc-staging-public.vercel.app"
        token = "fixture-" + "A_b9" * 12
        self.assertNotIn(b"REVALIDATE_UPSTREAM_URL=", receive.decode_env(encoded()))
        env = {**ENV, "REVALIDATE_UPSTREAM_URL": url, "REVALIDATE_VERCEL_BYPASS_SECRET": token}
        decoded = receive.decode_env(encoded(env))
        self.assertIn(f"REVALIDATE_UPSTREAM_URL={url}\n".encode(), decoded)
        self.assertIn(f"REVALIDATE_VERCEL_BYPASS_SECRET={token}\n".encode(), decoded)
        for missing in ("REVALIDATE_UPSTREAM_URL", "REVALIDATE_VERCEL_BYPASS_SECRET"):
            invalid = {k:v for k,v in env.items() if k != missing}
            with self.assertRaises(receive.Rejected) as err:
                receive.decode_env(encoded(invalid))
            self.assertNotIn(token, str(err.exception))
        for wrong_url in ("", "http://nmdc-staging-public.vercel.app", url + ":443", url + "/",
                          url + "?x=1", url + "#x", "https://bad@" + url.split("://")[1],
                          "https://other.vercel.app", url + ".evil.test"):
            with self.assertRaises(receive.Rejected) as err:
                receive.decode_env(encoded({**env, "REVALIDATE_UPSTREAM_URL": wrong_url}))
            self.assertNotIn(token, str(err.exception))
        for bad_token in ("", "a" * 31, "a" * 129, "a" * 32 + " ", "a" * 32 + '"', "é" * 32):
            with self.assertRaises(receive.Rejected):
                receive.decode_env(encoded({**env, "REVALIDATE_VERCEL_BYPASS_SECRET": bad_token}))
        for extra in ("REVALIDATE_VERCEL_BYPASS_SECRET=" + token, "REVALIDATE_UPSTREAM_URL=" + url,
                      "REVALIDATE_FUTURE_UNREVIEWED=" + token):
            with self.assertRaisesRegex(receive.Rejected, "^unknown/duplicate environment key$") as err:
                receive.decode_env(encoded(env, extra=extra))
            self.assertNotIn(token, str(err.exception))

    def test_oversized(self):
        data=f"NMDC-STAGING-V1\n{SHA}\n{receive.MAX_COMPRESSED+1}\n".encode()
        with self.assertRaises(receive.Rejected): self.parse(data)
    def test_values_not_expanded(self):
        v=receive.decode_env(encoded({**ENV,"SMTP_PASSWORD":"x$another#012"}))
        self.assertIn(b"SMTP_PASSWORD=x$another#012",v)

class RollbackTest(unittest.TestCase):
    def test_restores_exact_old_env_image_on_health_failure(self):
        with tempfile.TemporaryDirectory() as raw:
            root=Path(raw);(root/"runtime.env").write_bytes(b"OLD=secret\n")
            (root/"image.env").write_bytes(b"NMDC_IMAGE=nmdc-backend:abcdef0\n")
            old={"Image":"sha256:old","Config":{"Image":"nmdc-backend:abcdef0"}}
            candidate={"Id":"sha256:new","Architecture":"amd64","Config":{"User":"node","Labels":{"org.opencontainers.image.revision":SHA}}}
            def mock_docker(*args,**kwargs):
                if args[:2]==("image","inspect"):
                    return json.dumps([candidate if args[2].endswith(SHA) else {"Id":"sha256:old"}]).encode()
                return b""
            with patch.object(receive,"ROOT",root),patch.object(receive,"docker",side_effect=mock_docker),patch.object(receive.subprocess,"run",return_value=type("R",(),{"returncode":1})()),patch.object(receive,"read_manifest",return_value=[1]),patch.object(receive,"current_ledger",return_value=[1]),patch.object(receive,"inspect_container",return_value=old),patch.object(receive,"compose_up") as up,patch.object(receive,"check_local",side_effect=[receive.Rejected("new fails"),None]) as check:
                with self.assertRaises(receive.Rejected): receive.deploy(SHA,b"NEW=secret\n",root/"x",{"sha256:new"},root)
                self.assertEqual(up.call_count,2)
                self.assertEqual([call.args[0] for call in check.call_args_list],["sha256:new","sha256:old"])
                self.assertEqual((root/"runtime.env").read_bytes(),b"OLD=secret\n")
                self.assertEqual((root/"image.env").read_bytes(),b"NMDC_IMAGE=nmdc-backend:abcdef0\n")
    def test_ledger_drift_prevents_recreate(self):
        with tempfile.TemporaryDirectory() as raw:
            root=Path(raw)
            candidate={"Id":"sha256:new","Architecture":"amd64","Config":{"User":"node","Labels":{"org.opencontainers.image.revision":SHA}}}
            with patch.object(receive,"ROOT",root),patch.object(receive,"docker",return_value=json.dumps([candidate]).encode()),patch.object(receive.subprocess,"run",return_value=type("R",(),{"returncode":1})()),patch.object(receive,"read_manifest",return_value=[1]),patch.object(receive,"current_ledger",return_value=[2]),patch.object(receive,"compose_up") as up:
                with self.assertRaises(receive.Rejected): receive.deploy(SHA,b"NEW=secret\n",root/"x",{"sha256:new"},root)
                up.assert_not_called()

if __name__=="__main__": unittest.main()
