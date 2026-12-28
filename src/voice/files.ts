// Da dove arrivano le voci. Supertonic 3 di Supertone (BigScience Open RAIL-M), nella versione a 8 bit del progetto sherpa-onnx.
// Si scaricano dagli archivi originali, a una revisione fissa, e si controlla l'impronta di ogni file.
const A = 'https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/';
const B = 'https://huggingface.co/TugayGul/tts/resolve/main/';
/** Lo stesso contenuto in un solo archivio, da scaricare a mano se il browser non riesce. */
export const ARCHIVE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2';
export type VoiceFile = { id: string; name: string; size: number; sha: string; from: string[] };
const m = (id: string, name: string, size: number, sha: string, dir: string): VoiceFile => ({ id, name, size, sha, from: [A + name, B + dir + name] });
export const FILES: VoiceFile[] = [
  m('index', 'unicode_indexer.bin', 262144, '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30', 'sherpa/'),
  m('voices', 'voice.bin', 517168, '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8', 'sherpa/'),
  m('duration', 'duration_predictor.int8.onnx', 3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db', 'onnx/'),
  m('vocoder', 'vocoder.int8.onnx', 25991073, 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152', 'onnx/'),
  m('text', 'text_encoder.int8.onnx', 36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff', 'onnx/'),
  m('vector', 'vector_estimator.int8.onnx', 78400833, '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd', 'onnx/'),
];
/** Il motore che esegue la rete, compresso. Sta nel progetto: accanto alla pagina se c'è un sito, su GitHub se il file è aperto da solo. */
const near = typeof location !== 'undefined' && location.protocol.startsWith('http') ? [new URL('./engine/ort.wasm.gz', location.href.split('#')[0]).href] : [];
export const ORT: VoiceFile = { id: 'wasm', name: 'ort.wasm.gz', size: 3799585, sha: '62e62a6ffdf619890119845288b8c5904cc9b8179fab8b8e1ed7f3df4017cb93', from: [...near, 'https://raw.githubusercontent.com/saleemiasim98/test/main/docs/engine/ort.wasm.gz'] };
export const TOTAL = [...FILES, ORT].reduce((n, f) => n + f.size, 0);
