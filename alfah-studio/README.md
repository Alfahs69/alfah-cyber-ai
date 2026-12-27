# Al’Fah Cyber AI · Voice Studio

A responsive React, TypeScript and Tailwind CSS workspace for Hausa video dubbing.

## Run locally

Install Node.js 20 or later, then run `npm install`. Start `npm run server` in one terminal and `npm run dev` in another. Open the Vite URL shown in the terminal. For a production build, run `npm run build` and `npm start`, then open http://localhost:3001.

## Integration

The interface submits URLs or video files to the local server. Without a configured adapter, the server returns an explicit unavailable message. No processing results or progress are simulated.

Set ELEVENLABS_API_KEY and DUBBING_ADAPTER in the server process environment. The latter is the path to an ES module implementing the contract below. The example file documents the contract and does not implement a provider. Verify current ElevenLabs dubbing capabilities, Hausa support and account permissions before implementing the adapter.

```js
export async function processVideo({source, outputPath, targetLanguage, apiKey, onProgress}) {
  // Submit to the real provider, poll its status, report actual progress,
  // then write the finished MP4 to outputPath. Throw on failure.
  // source is {url} or {buffer, filename}. targetLanguage is 'ha'.
}
```

Credentials remain in the server process. The adapter is responsible for provider communication and handling source URLs. Jobs and completed videos are stored in workspace-data. The server is intended for local development. Production deployment needs user authentication, per-account authorization, durable job queues, storage and retention controls, URL ingestion protections, and billing. Free and Premium screens are account interface previews; billing is not connected. Environment files are not loaded automatically, so set variables in the shell or use your deployment environment.
