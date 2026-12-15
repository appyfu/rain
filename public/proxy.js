// The only file that talks to Scramjet.
window.RainProxy = (() => {
  let scramjet, frame, ready;

  function init() {
    ready ??= (async () => {
      if (!("serviceWorker" in navigator)) {
        throw new Error("service workers need https or localhost");
      }
      const { ScramjetController } = $scramjetLoadController();
      scramjet = new ScramjetController({
        files: {
          wasm: "/scram/scramjet.wasm.wasm",
          all: "/scram/scramjet.all.js",
          sync: "/scram/scramjet.sync.js",
        },
      });
      await scramjet.init();
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const scheme = location.protocol === "https:" ? "wss://" : "ws://";
      const wisp = scheme + location.host + "/wisp/";
      const connection = new BareMux.BareMuxConnection("/baremux/worker.js");
      await connection.setTransport("/libcurl/index.mjs", [{ wisp, websocket: wisp }]);
    })().catch((error) => {
      ready = undefined; // allow a retry
      throw error;
    });
    return ready;
  }

  return {
    async open(url, container) {
      await init();
      if (!frame) {
        frame = scramjet.createFrame();
        frame.frame.id = "view-frame";
        container.append(frame.frame);
      }
      frame.go(url);
    },
    back: () => frame?.back(),
    forward: () => frame?.forward(),
    reload: () => frame?.reload(),
    close() {
      frame?.frame.remove();
      frame = undefined;
    },
    isOpen: () => Boolean(frame),
  };
})();
