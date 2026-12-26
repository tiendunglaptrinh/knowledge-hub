# 0010 · A calendar, not a library

**Status:** Accepted
**Date:** 2026-12-26

Supersedes [0006](0006-document-rendering.md) and [0009](0009-compose-documents-in-app.md), and the
"deadline is a kind of note" part of [0008](0008-notes-as-a-separate-entity.md).

## Context

The application was built around a library of documents sorted into categories. In use, that half
earned little: the author's vault held 6 items against 11 checklists and 130 tasks. The library
still took most of the sidebar, the settings and the code.

## Options considered

**Keep the library, hide it behind a setting.** Nobody loses a feature, but every screen, migration
and test keeps paying for it.

**Drop the old tables in the migration.** Cleaner schema, but it destroys the only record of which
file belonged to which title, to save a few kilobytes.

**Remove the code, leave the data.** Chosen.

## Decision

Four destinations: Deadline, Checklist, Notes, Statistics. Deadlines get their own table, because a
class timetable needs an end time, a place and a weekly repeat, and a note needs none of them.

Migration v5 copies dated notes into `deadlines` and leaves `categories`, `items`, `assets` and
`tags` untouched and unread. `assets/` is never modified.

The interface first borrowed from the Vietnamese tear-off calendar, green board and red Sundays. It
read as a government office and was replaced in 0.3.1 by the Jira-like design described in the
[UI guide](../08-ui-guide.md).

## Consequences

- Old documents are reachable only through the file manager.
- An older build refuses an upgraded vault, so migrating first writes `knowledge.db.bak-v<n>`.
- Bringing documents back means new code, not a revert; their tables are still there to read.
