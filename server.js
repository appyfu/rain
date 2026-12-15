import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { libcurlPath } from "@mercuryworkshop/libcurl-transport";
import { baremuxPath } from "@mercuryworkshop/bare-mux/node";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

// Keep the proxy from being used to reach your own machine or network.
Object.assign(wisp.options, {
  allow_udp_streams: false,
  allow_private_ips: false,
  allow_loopback_ips: false,
  dns_servers: ["1.1.1.3", "1.0.0.3"], // Cloudflare family filter
});

const app = Fastify({
  serverFactory: (handler) =>
    createServer()
      .on("request", (req, res) => {
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
        handler(req, res);
      })
      .on("upgrade", (req, socket, head) => {
        if (req.url === "/wisp/") wisp.routeRequest(req, socket, head);
        else socket.end();
      }),
});

await app.register(fastifyStatic, {
  root: fileURLToPath(new URL("./public/", import.meta.url)),
});

for (const [prefix, root] of [
  ["/scram/", scramjetPath],
  ["/libcurl/", libcurlPath],
  ["/baremux/", baremuxPath],
]) {
  await app.register(fastifyStatic, { root, prefix, decorateReply: false });
}

const port = Number(process.env.PORT) || 8080;
const host = process.env.HOST || "127.0.0.1";
await app.listen({ port, host });
console.log(`rain is running on http://localhost:${port}`);
