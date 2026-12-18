# ReelRoom

A private, local-first movie shelf. Movies and optional video files are stored in the browser's IndexedDB, so the collection remains after a refresh and does not upload your files.

## Run it

From this directory, start a local web server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Movie ratings and details

ReelRoom can fetch a movie's year, synopsis, poster, IMDb score, Rotten Tomatoes rating, Metascore, genre, runtime, director, and cast from [OMDb](https://www.omdbapi.com/). Add your OMDb API key under **Settings & API key**. The key is stored in this browser only. Each movie also has a Google Search link for checking current search results.

Without an API key, movies can still be added, searched, favorited, and played. Add a video file when creating a movie to play it in the browser. Video playback depends on the file format supported by the browser. Browser storage is device-specific and may have size limits; clearing site data removes the saved collection.
