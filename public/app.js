(() => {
  const $ = (id) => document.getElementById(id);
  const WIDTH = 700;
  const HEIGHT = 470;
  let pip = null;      // Document Picture-in-Picture window
  let destroy = null;  // tears down the mounted terminal

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function progress(bar, label, ms, text) {
    const start = Date.now();
    return new Promise((resolve) => {
      const tick = () => {
        const done = Math.min(1, (Date.now() - start) / ms);
        bar.style.width = `${done * 100}%`;
        label.textContent = `${text} ${Math.floor(done * 100)}%`;
        if (done < 1) setTimeout(tick, 60);
        else resolve();
      };
      tick();
    });
  }

  async function boot() {
    await progress($("boot-bar"), $("boot-label"), 2000, "loading rain...");
    await sleep(200);
    $("boot").hidden = true;
    $("get").hidden = false;
  }

  $("download").addEventListener("click", async () => {
    $("download").disabled = true;
    $("dl-track").hidden = false;
    // 1 to 4 seconds. Browsers only allow the pop-out for about 5s after a click.
    const ms = 1000 + Math.random() * 3000;
    await progress($("dl-bar"), $("dl-label"), ms, "downloading...");
    $("dl-label").textContent = "download complete.";
    await popOut();
  });

  function closeTerminal() {
    destroy?.();
    destroy = null;
    const old = pip;
    pip = null;
    old?.close();
    $("float").hidden = true;
    $("launch").hidden = false;
    $("reopen").hidden = false;
  }

  const hooks = {
    async open(url) {
      $("viewer").hidden = false;
      try {
        await RainProxy.open(url, $("viewer-body"));
      } catch (error) {
        if (!RainProxy.isOpen()) $("viewer").hidden = true;
        throw error;
      }
      window.focus(); // bring the main tab forward
    },
    back: () => RainProxy.back(),
    forward: () => RainProxy.forward(),
    reload: () => RainProxy.reload(),
    closeView() {
      RainProxy.close();
      $("viewer").hidden = true;
    },
    exit: closeTerminal,
  };

  async function popOut() {
    if (destroy) return pip?.focus();
    $("launch").hidden = true;
    $("reopen").hidden = true;

    if ("documentPictureInPicture" in window) {
      try {
        pip = await documentPictureInPicture.requestWindow({
          width: WIDTH,
          height: HEIGHT,
          preferInitialWindowPlacement: true,
        });
      } catch {
        // click expired (slow or background tab): ask for one more
        $("launch").hidden = false;
        $("reopen").hidden = false;
        return;
      }
      // copy the styles in; reading the <style> text works from file:// too
      const style = pip.document.createElement("style");
      style.textContent = $("rain-css").textContent;
      pip.document.head.append(style);
      pip.document.title = "rain";
      pip.document.body.className = "popup";
      pip.addEventListener("pagehide", () => {
        if (pip) closeTerminal();
      });
      try {
        destroy = RainTerminal.mount(pip.document, pip.document.body, hooks);
      } catch (error) {
        // show what broke instead of a blank window
        pip.document.body.textContent = `rain failed to start: ${error.message}`;
        pip.document.body.style.color = "#ff8080";
      }
    } else {
      // Firefox and Safari: a floating window inside the page instead
      $("float").hidden = false;
      destroy = RainTerminal.mount(document, $("float-body"), hooks);
    }
  }

  $("launch").addEventListener("click", popOut);
  $("reopen").addEventListener("click", popOut);
  $("float-close").addEventListener("click", closeTerminal);
  $("view-close").addEventListener("click", hooks.closeView);

  // drag the floating window by its title bar
  $("float-bar").addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    const box = $("float");
    const rect = box.getBoundingClientRect();
    const dx = event.clientX - rect.left;
    const dy = event.clientY - rect.top;
    const bar = $("float-bar");
    bar.setPointerCapture(event.pointerId);
    bar.onpointermove = (e) => {
      box.style.left = `${Math.max(0, e.clientX - dx)}px`;
      box.style.top = `${Math.max(0, e.clientY - dy)}px`;
      box.style.transform = "none";
    };
    bar.onpointerup = () => (bar.onpointermove = bar.onpointerup = null);
  });

  boot();
})();
