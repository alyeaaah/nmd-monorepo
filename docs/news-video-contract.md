# Versioned video story contract (S12-01)

## Provider policy

Owner-confirmed on 2027-01-01: YouTube privacy-enhanced embedding
(`www.youtube-nocookie.com`) is the initial allowlisted provider because it
does not relay video bandwidth through the NMDC VPS or Vercel. No player,
provider API request, upload, token, paid signup or production activation is
part of this change. No arbitrary provider, iframe HTML, player URL, or external
caption URL is accepted. Only a case-sensitive 11-character ASCII ID is stored.
The future reader (S12-03) constructs a fixed HTTPS embed URL and does not
autoplay. Review embed rights, captions, availability and audience designation
with the provider; syntactic validation is not proof a video exists or is
embeddable. Official guidance:
- https://support.google.com/youtube/answer/171780
- https://developers.google.com/youtube/player_parameters
- https://developers.google.com/youtube/terms/required-minimum-functionality

Cloudinary video is a possible later provider via a separately reviewed
contract, including explicit budget, resource type, and caption delivery.
It consumes video delivery credits: https://cloudinary.com/documentation/billing_and_plans.

## API

`POST /api/v1/admin/news` and `PATCH /api/v1/admin/news/{id}` accept an optional
`video` property. Omitted means preserve the latest saved revision;
`null` explicitly removes video in a new private revision. Example (synthetic
identifier; do not fetch it):

```json
{
  "expectedRevisionVersion": 2,
  "video": {
    "contractVersion": 1,
    "provider": "youtube",
    "videoId": "Example1234",
    "poster": {
      "url": "https://fixture.invalid/cover.jpg",
      "altText": "A reporter in the newsroom"
    },
    "captionTrack": {"language": "id", "verified": true},
    "transcript": "Transkrip yang dapat dibaca ketika video tidak tersedia."
  }
}
```

Poster URL and alt text must match this revision's cover. The cover must be
an active, verified image from the editorial registry at submission, approval
and scheduled release. No extra media placement type is introduced. This
uses the existing media reference lifecycle rather than trusting a user URL.
The caption track is provider-native; an editor must manually verify it is
available in the declared language; the flag is not an automated verification.
Transcript is bounded plain text (20,000 characters, no unsafe control
characters). The later UI must render it as text, never insert it as HTML.
The underlying article remains required to have meaningful body text or a
complete accessible gallery, so existing readers remain usable before the
player is delivered. The existing rich-text allowlist remains unchanged.

An incomplete draft such as `{"contractVersion":1,"provider":"youtube"}`
can be saved, but cannot enter review/publish. A request with a URL in
`videoId`, an unknown provider, a credential-bearing/HTTP poster, unknown
fields such as `embedHtml` or a caller-supplied caption URL is rejected with
400. A missing or inactive verified cover prevents publishing at review.
The human reviewer must inspect the exact revision. Scheduled release
rechecks the same contract and cover; it cannot promote an invalid snapshot.

Staff detail and exact-version preview contain working metadata. Public
detail (ID, slug, lead) includes only a fully validated approved live
revision's video (or null). Lists never select the transcript or video.
Correction saves do not affect the live snapshot; withdrawal makes public
detail unavailable and keeps the private working copy; republish requires
review. Public video has no internal asset or staff ID.

## Migration and deployment

Additive nullable JSONB on `news_revisions` only, with a JSON object and size
guard. Old revisions stay null; no table replacement, data backfill or new
public database grants. Migration is applied in dependency order after the
approved-body search migration. Roll back application code only, retain the
column; do not use the old editor for video revisions and do not drop video
data without a reviewed migration. Do not activate a new renderer or
promote this feature to staging before S12-02, -03 and -04 are integrated and
the reader's blocked-playback transcript path, mobile/keyboard and privacy
behavior are verified.
