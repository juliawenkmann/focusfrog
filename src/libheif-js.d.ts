// The parts of libheif-js used in util/imageResize.ts.
declare module 'libheif-js/wasm-bundle' {
  interface HeifImage {
    get_width(): number;
    get_height(): number;
    display(target: ImageData, done: (shown: ImageData | null) => void): void;
  }
  const libheif: { HeifDecoder: new () => { decode(data: ArrayBuffer): HeifImage[] } };
  export default libheif;
}
