---
name: qq-group-files
description: Browse and download QQ group files through a local OneBot v11 HTTP service (NapCatQQ, LLOneBot, Lagrange) using the qq-group-files MCP tools. Use when the user asks to inspect a QQ account, list groups or group folders, find files in a QQ group, get a direct download link, or save a group file locally.
---

# QQ Group Files

The `qq-group-files` MCP server talks to a local OneBot v11 HTTP endpoint and exposes five tools. It never connects to QQ servers directly and stores no credentials.

## Workflow

1. Call `qq_health_check()` first to confirm OneBot is reachable and see the logged-in account and effective download directory.
2. Call `qq_list_groups(query="<optional>")` to find the target `group_id`.
3. Call `qq_list_group_files(group_id=<id>, folder_id="<optional>", query="<optional>")` to browse the group root or a subfolder. Use the returned `file_id` and `busid` for the next step; a folder's `folder_id` opens that subfolder.
4. Call `qq_get_file_url(group_id=<id>, file_id="<file_id>", busid=<busid>)` when only the direct link is needed.
5. Call `qq_download_group_file(group_id=<id>, file_id="<file_id>", file_name="<name>", busid=<busid>, dest_dir="<optional>")` to save the file. Files go to `QQ_FILES_DOWNLOAD_DIR` (default `~/Downloads/QQGroupFiles`) unless `dest_dir` is given.
   - On the MCP server (Windows), set `auto_extract_zip=true` to extract a downloaded `.zip` into a sibling folder.

## Notes

- `busid` defaults to `102` when omitted.
- File names are sanitized before saving; downloads are written to the local directory you configure.
- Requires a running OneBot v11 HTTP service, e.g. `ONEBOT_HTTP_URL=http://127.0.0.1:3000`; add `ONEBOT_ACCESS_TOKEN` if OneBot uses a token.
- Only read or download group files you are authorized to access.
