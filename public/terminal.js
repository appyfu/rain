window.RainTerminal = (() => {
  const RESET_MS = 5 * 60 * 1000;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const HELP = [
    "open <link>     browse a site through the proxy",
    "back | forward | reload | close",
    "print <text>    print something",
    "time            current date and time",
    "flip            flip a coin",
    "roll [sides]    roll a die (default 6)",
    "8ball <q>       ask the 8-ball",
    "rps <choice>    rock, paper, scissors",
    "joke            a bad joke",
    "storm | drizzle change the weather",
    "clear | reset | exit",
  ];

  const JOKES = [
    "why do programmers hate nature? too many bugs.",
    "what falls but never gets hurt? rain.",
    "there are 10 kinds of people: those who read binary and those who don't.",
    "what does a cloud wear under its coat? thunderwear.",
  ];

  function normalize(input) {
    const text = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : "https://" + input;
    const url = new URL(text); // throws on nonsense
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("bad protocol");
    if (!url.hostname.includes(".")) throw new Error("no domain");
    return url.href;
  }

  // hooks: { open(url), back(), forward(), reload(), closeView(), exit() }
  function mount(doc, root, hooks) {
    const win = doc.defaultView;
    const el = (tag, className, text) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };

    const term = el("div", "term");
    const title = el("div", "term-title", "welcome to rain");
    const scene = el("div", "term-art");
    const out = el("div", "term-out");
    const line = el("label", "term-line");
    const input = el("input", "term-input");
    input.spellcheck = false;
    input.autocomplete = "off";
    input.setAttribute("aria-label", "command");
    line.append(el("span", "", "C:\\rain>"), input);
    term.append(title, scene, out, line);
    root.append(term);
    const art = RainArt.mount(doc, scene);

    let history = [];
    let cursor = 0;
    let resetAt = Date.now() + RESET_MS;

    function print(text = "", className = "") {
      out.append(el("div", className, text));
      while (out.childNodes.length > 200) out.firstChild.remove();
      out.scrollTop = out.scrollHeight;
    }

    function reset() {
      out.replaceChildren();
      history = [];
      cursor = 0;
      art.setWeather("rain");
      input.value = "";
      resetAt = Date.now() + RESET_MS;
      print("type help to see commands.");
    }

    async function run(raw) {
      const [name, ...args] = raw.trim().split(/\s+/);
      const rest = raw.trim().slice(name.length).trim();

      switch (name.toLowerCase()) {
        case "help":
          HELP.forEach((h) => print(h));
          break;
        case "print":
        case "echo":
          print(rest);
          break;
        case "open": {
          if (!rest) return print("usage: open <link>", "err");
          let url;
          try {
            url = normalize(rest);
          } catch {
            return print(`not a valid link: ${rest}`, "err");
          }
          print(`opening ${url} ...`);
          try {
            await hooks.open(url);
            print("sent to the main tab.", "ok");
          } catch (error) {
            print(`proxy error: ${error.message}`, "err");
          }
          break;
        }
        case "back":
          hooks.back();
          break;
        case "forward":
          hooks.forward();
          break;
        case "reload":
          hooks.reload();
          break;
        case "close":
          hooks.closeView();
          print("page closed.");
          break;
        case "time":
        case "date":
          print(new Date().toLocaleString());
          break;
        case "flip":
          print(pick(["heads", "tails"]));
          break;
        case "roll": {
          const sides = Number(args[0] ?? 6);
          if (!Number.isInteger(sides) || sides < 2) return print("usage: roll [sides]", "err");
          print(`you rolled ${1 + Math.floor(Math.random() * sides)}`);
          break;
        }
        case "8ball":
          print(rest ? pick(["yes.", "no.", "maybe.", "ask again later.", "definitely.", "doubt it."]) : "ask a question first.");
          break;
        case "rps": {
          const moves = ["rock", "paper", "scissors"];
          const mine = moves.indexOf((args[0] ?? "").toLowerCase());
          if (mine < 0) return print("usage: rps rock|paper|scissors", "err");
          const theirs = Math.floor(Math.random() * 3);
          const result = ["draw", "you win", "you lose"][(mine - theirs + 3) % 3];
          print(`rain picked ${moves[theirs]}: ${result}`);
          break;
        }
        case "joke":
          print(pick(JOKES));
          break;
        case "storm":
          art.setWeather("storm");
          print("storm incoming.");
          break;
        case "drizzle":
          art.setWeather("drizzle");
          print("light drizzle.");
          break;
        case "clear":
        case "cls":
          out.replaceChildren();
          break;
        case "reset":
          reset();
          break;
        case "exit":
          hooks.exit();
          break;
        default:
          print(`'${name}' is not a command. type help.`, "err");
      }
    }

    function onKey(event) {
      if (event.key === "Enter") {
        const raw = input.value.trim();
        input.value = "";
        if (!raw) return;
        history.push(raw);
        cursor = history.length;
        print(`C:\\rain>${raw}`, "cmd");
        run(raw);
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        cursor = Math.max(0, Math.min(history.length, cursor + (event.key === "ArrowUp" ? -1 : 1)));
        input.value = history[cursor] ?? "";
      }
    }

    input.addEventListener("keydown", onKey);
    term.addEventListener("click", () => {
      if (!String(win.getSelection())) input.focus();
    });

    // Timers belong to the pop-out window so a background tab doesn't slow them.
    const clock = win.setInterval(() => {
      if (Date.now() >= resetAt) reset();
    }, 1000);

    reset();
    input.focus();

    return function destroy() {
      art.destroy();
      win.clearInterval(clock);
      term.remove();
    };
  }

  return { mount, normalize };
})();
