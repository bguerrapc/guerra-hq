# Headquarters

A private, local-first headquarters for tasks, objectives, projects and learning, notes, checklists, a calendar, focus, household, finance, a journal, a library of interests and rewards. Plain HTML, CSS and JavaScript, with no server of its own.

- Everything is saved on the device first, and works with no connection.
- With a Google account connected, the data is kept in that person's own Google Drive, in files only this app can see. It uses the `drive.file` permission and nothing wider.
- Pictures for the Library and the Store are looked up only when the person asks. Only the title is sent, to public catalogues: MyAnimeList through Jikan, TVmaze, TMDB (with the person's own key), Open Library, Google Books, MusicBrainz with the Cover Art Archive, Wikimedia Commons and Openverse. It can be turned off in Settings.
- There is no tracking and no outside AI. This repository holds only the program, never anyone's data.

`config.js` holds the Google Client ID. It is public by design: it names the app and is not a password.

The fonts Inter and Newsreader are included under the SIL Open Font License; see `fonts/`.
