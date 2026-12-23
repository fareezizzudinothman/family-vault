# Gallery API

Paths start with `/api/gallery`. All need gallery.view; changes also need gallery.manage, except favourites. Items the caller may not see answer `404`.

- `GET /`: `{ media, total, pages, tags, limits }`. Filters: `search`, `kind` (`photo`, `video`), `category`, `tag`, `member`, `album`, `favourite`, `trashed`, `page`.
- `POST /?album=&visibility=&date=`: the file as the request body, type `application/octet-stream`, with the encoded name in `X-File-Name`. `201 { id, duplicate: false }`, or `200` with `duplicate: true` if it was already there.
- `GET /:id`: `{ media }`
- `GET /:id/thumbnail`, `/preview`, `/original`: the file. `original` supports `Range` and `?download=true`.
- `PUT /:id` `{ version, caption, description, category, takenAt, visibility, tags, memberIds }`: `204`
- `PUT /:id/poster`: a JPEG, PNG or WebP as the picture of a video, up to 5 MB. `204`
- `PUT /:id/favourite`, `DELETE /:id/favourite`: `204`
- `POST /:id/trash`, `/restore`: `204`
- `DELETE /:id`: only from the trash. Needs gallery.delete, unless it is the caller's own private item. `204`
- `GET /albums`, `GET /albums/:id`: albums with `count` and `coverId`
- `POST /albums` `{ title, description, visibility }`: `201 { id }`
- `PUT /albums/:id` (also `version`), `DELETE /albums/:id`: `204`
- `POST /albums/:id/media` `{ mediaIds }`: `{ added }`
- `DELETE /albums/:id/media/:mediaId`: `204`

`takenAt` and `date` are clock times without a time zone: `2024-05-01T18:30:00`.

Error codes: `IN_TRASH`, `NOT_IN_TRASH`, `NOT_A_VIDEO`, `CHANGED_MEANWHILE`, `CONFLICT` (409), `NOT_YOURS` (403), `UNSUPPORTED_FILE` (415), `FILE_TOO_LARGE` (413), `STORAGE_FULL` (507).
