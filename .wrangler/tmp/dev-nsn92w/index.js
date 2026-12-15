var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// wrangler-modules-watch:wrangler:modules-watch
var init_wrangler_modules_watch = __esm({
  "wrangler-modules-watch:wrangler:modules-watch"() {
    init_modules_watch_stub();
  }
});

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/modules-watch-stub.js
var init_modules_watch_stub = __esm({
  "../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/modules-watch-stub.js"() {
    init_wrangler_modules_watch();
  }
});

// src/table-relay.cjs
var require_table_relay = __commonJS({
  "src/table-relay.cjs"(exports, module) {
    init_modules_watch_stub();
    var route = /^\/games\/(?:connect-four\/relay\/[A-HJ-NP-Z2-9]{6}|delcard\/relay\/[A-HJ-NP-Z2-9]{4}(?:-m\d{1,3})?)$/;
    function createTableRelay() {
      const rooms = /* @__PURE__ */ new Map();
      return /* @__PURE__ */ __name(function connect(socket, path) {
        let room;
        let id;
        const timeout = setTimeout(() => socket.close(1008, "Join timeout"), 1e4);
        function send(target, packet) {
          if (target?.readyState !== 1) return;
          if (target.bufferedAmount > 1048576) return target.close(1008, "Slow connection");
          target.send(JSON.stringify(packet));
        }
        __name(send, "send");
        function reject(type) {
          send(socket, ["error", type]);
          socket.close(1008, type);
        }
        __name(reject, "reject");
        socket.addEventListener("message", ({ data }) => {
          if (typeof data !== "string" || data.length > 262144) return socket.close(1009);
          let packet;
          try {
            packet = JSON.parse(data);
          } catch {
            return socket.close(1007);
          }
          if (!Array.isArray(packet)) return socket.close(1008);
          const [action, key, payload] = packet;
          if (!room) {
            clearTimeout(timeout);
            if (action === "host") {
              if (rooms.has(path)) return reject("unavailable-id");
              room = { host: socket, guests: /* @__PURE__ */ new Map() };
              rooms.set(path, room);
            } else {
              if (action !== "join" || typeof key !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(key)) {
                return reject("invalid-id");
              }
              const target = rooms.get(path);
              if (!target) return reject("peer-unavailable");
              if (target.guests.has(key)) return reject("unavailable-id");
              const limit = path.startsWith("/games/connect-four/") ? 1 : 32;
              if (target.guests.size >= limit) return reject("room-full");
              room = target;
              id = key;
              room.guests.set(id, socket);
              send(room.host, ["join", id]);
            }
            return send(socket, ["open"]);
          }
          if (id) {
            if (action === "data") send(room.host, ["data", id, payload]);
          } else {
            const guest = room.guests.get(key);
            if (action === "data") send(guest, ["data", null, payload]);
            if (action === "leave") guest?.close(1e3);
          }
        });
        function leave() {
          clearTimeout(timeout);
          if (!room) return;
          if (id) {
            room.guests.delete(id);
            send(room.host, ["leave", id]);
          } else {
            rooms.delete(path);
            for (const guest of room.guests.values()) guest.close(1e3);
          }
          room = null;
        }
        __name(leave, "leave");
        socket.addEventListener("close", leave);
        socket.addEventListener("error", leave);
      }, "connect");
    }
    __name(createTableRelay, "createTableRelay");
    module.exports = { route, createTableRelay };
  }
});

// src/editor-navigation.cjs
var require_editor_navigation = __commonJS({
  "src/editor-navigation.cjs"(exports, module) {
    init_modules_watch_stub();
    var editorGuard = /async\(\{cancel:[\w$]+,shallow:[\w$]+\}\)=>\{[^{}]*Please save your changes before leaving`,\{theme:[\w$]+\}\)\),[^{}]*Please use the Done button to leave`,\{theme:[\w$]+\}\)\)\)\}/;
    module.exports = /* @__PURE__ */ __name(function configureEditorNavigation2(source) {
      if (!source.includes("Please use the Done button to leave")) return source;
      return source.replace(editorGuard, (hook) => {
        const dirty = hook.match(/([\w$]+\.hasUnsavedChanges)&&/);
        if (!dirty) return hook;
        return hook.replace("})=>{", `,type:plusType,delta:plusDelta})=>{
            const preferences = window.siseduPlus;
            const warn = preferences?.enabled("warnings") ?? true;
            const back = plusType === "popstate" && plusDelta < 0 && preferences?.enabled("back");
            if ((back || plusType === "leave") && (!warn || !${dirty[1]})) return;
        `).replace(dirty[0], `warn && ${dirty[0]}`);
      });
    }, "configureEditorNavigation");
  }
});

// src/webracing.cjs
var require_webracing = __commonJS({
  "src/webracing.cjs"(exports, module) {
    init_modules_watch_stub();
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    function createRelay2() {
      const rooms = /* @__PURE__ */ new Map();
      function newCode() {
        let code;
        do {
          code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => alphabet[byte % 32]).join("");
        } while (rooms.has(code));
        return code;
      }
      __name(newCode, "newCode");
      return /* @__PURE__ */ __name(function connect(socket) {
        let room;
        function send(message) {
          if (socket.readyState === 1) socket.send(JSON.stringify(message));
        }
        __name(send, "send");
        function broadcast(message) {
          for (const peer of room.seats) {
            if (peer && peer !== send) peer(message);
          }
        }
        __name(broadcast, "broadcast");
        function leave() {
          if (!room) return;
          const seat = room.seats.indexOf(send);
          room.seats[seat] = null;
          broadcast({ t: "peerleft", seat, seats: room.seats.map(Boolean) });
          if (!room.seats.some(Boolean)) rooms.delete(room.code);
          room = null;
        }
        __name(leave, "leave");
        function receive({ data }) {
          if (typeof data !== "string" || data.length > 16384) return;
          let message;
          try {
            message = JSON.parse(data);
          } catch {
            return;
          }
          if (!message || typeof message.t !== "string") return;
          if (!room) {
            const host = message.t === "create";
            if (!host && message.t !== "join") return;
            const code = host ? newCode() : message.code;
            if (host) rooms.set(code, { code, seats: Array(4).fill(null) });
            const lobby = rooms.get(code);
            if (!lobby || lobby.started || !host && !lobby.seats[0]) {
              return send({ t: "error", msg: "Room unavailable" });
            }
            const seat = lobby.seats.indexOf(null);
            if (seat < 0) return send({ t: "error", msg: "Room is full" });
            room = lobby;
            room.seats[seat] = send;
            const seats = room.seats.map(Boolean);
            send({ t: "room", code, role: host ? "host" : "guest", seat, seats });
            broadcast({ t: "peer", seat, seats });
          } else if (message.t === "start" && room.seats[0] === send && !room.started) {
            room.seats = room.seats.filter(Boolean);
            room.started = true;
            room.seats.forEach((peer, car) => {
              if (car) peer({ ...message, seat: 0, car, cars: room.seats.length });
            });
          } else if (room.started && ["input", "hash", "ping", "pong"].includes(message.t)) {
            broadcast({ ...message, seat: room.seats.indexOf(send) });
          }
        }
        __name(receive, "receive");
        socket.addEventListener("message", receive);
        socket.addEventListener("close", leave);
        socket.addEventListener("error", leave);
      }, "connect");
    }
    __name(createRelay2, "createRelay");
    module.exports = createRelay2;
  }
});

// .wrangler/tmp/bundle-0qdkMU/middleware-loader.entry.ts
init_modules_watch_stub();

// .wrangler/tmp/bundle-0qdkMU/middleware-insertion-facade.js
init_modules_watch_stub();

// src/index.js
init_modules_watch_stub();
var import_table_relay = __toESM(require_table_relay());
var import_editor_navigation = __toESM(require_editor_navigation());
var import_webracing = __toESM(require_webracing());
import googleVerification from "./8c81998bc512e56dc69b5fb2887a0549ed14077c-googlee31b11090d263f9c.html";
var RacingRooms = class {
  static {
    __name(this, "RacingRooms");
  }
  constructor() {
    this.connect = (0, import_webracing.default)();
    this.connectTable = import_table_relay.default.createTableRelay();
  }
  fetch(request) {
    const path = new URL(request.url).pathname;
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    if (import_table_relay.default.route.test(path)) this.connectTable(server, path);
    else this.connect(server);
    return new Response(null, { status: 101, webSocket: client });
  }
};
var TARGET = "https://www.sisedu.org";
function cleanHeaders(res) {
  const headers = new Headers();
  for (const [key, value] of res.headers) {
    const lower = key.toLowerCase();
    if (lower === "set-cookie") {
      headers.append("set-cookie", value.replace(/;\s*Domain=[^;]+/i, ""));
    } else if (lower !== "content-security-policy" && lower !== "x-frame-options") {
      headers.append(key, value);
    }
  }
  return headers;
}
__name(cleanHeaders, "cleanHeaders");
var src_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/googlee31b11090d263f9c.html") {
      return new Response(googleVerification, {
        headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }
    const table = import_table_relay.default.route.test(url.pathname);
    if (table || url.pathname === "/games/webracing/relay") {
      if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response(null, { status: 426 });
      }
      const origin = req.headers.get("Origin");
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      const id = env.RACING_ROOMS.idFromName(table ? url.pathname : "webracing");
      return env.RACING_ROOMS.get(id).fetch(url.href, { headers: { Upgrade: "websocket" } });
    }
    if ((req.method === "GET" || req.method === "HEAD") && (url.pathname === "/plus/settings" || url.pathname === "/plus/settings/")) {
      return new Response(null, { status: 308, headers: { Location: "/settings/plus" } });
    }
    if ((req.method === "GET" || req.method === "HEAD") && (url.pathname === "/settings/plus" || url.pathname === "/settings/plus/")) {
      return new Response(null, { status: 302, headers: { Location: "/settings?sisedu-plus=1" } });
    }
    if ((req.method === "GET" || req.method === "HEAD") && (url.pathname === "/games" || url.pathname === "/games/")) {
      url.pathname = "/games/";
      return env.ASSETS.fetch(new Request(url, req));
    }
    if ((req.method === "GET" || req.method === "HEAD") && /^\/games\/delcard\/(?:join|stats|(?:game|games|decks|dice|lab)(?:\/[\w-]+)*)\/?$/.test(url.pathname)) {
      url.pathname = "/games/delcard/";
      return env.ASSETS.fetch(new Request(url, req));
    }
    if (url.pathname.startsWith("/plus/")) {
      const assetPath = url.pathname.slice("/plus".length);
      if (!["/skin.js", "/skin.css", "/early.js", "/sisedu-plus.svg"].includes(assetPath)) {
        return new Response(null, { status: 404 });
      }
      url.pathname = assetPath;
      return env.ASSETS.fetch(new Request(url, req));
    }
    const upstreamUrl = TARGET + url.pathname + url.search;
    const upstreamReq = new Request(upstreamUrl, req);
    upstreamReq.headers.set("origin", TARGET);
    if (req.headers.get("referer")) {
      upstreamReq.headers.set("referer", TARGET + url.pathname);
    }
    let res = await fetch(upstreamReq, { redirect: "manual" });
    const loc = res.headers.get("location");
    if (loc) {
      try {
        const u = new URL(loc, TARGET);
        if (u.host === new URL(TARGET).host) {
          const headers2 = cleanHeaders(res);
          headers2.set("location", u.pathname + u.search + u.hash);
          res = new Response(res.body, { status: res.status, headers: headers2 });
        }
      } catch (e) {
      }
    }
    const type = res.headers.get("content-type") || "";
    const isHtml = type.includes("text/html");
    const isJs = type.includes("javascript");
    if (!isHtml && !isJs) {
      return new Response(res.body, { status: res.status, headers: cleanHeaders(res) });
    }
    const publicUrl = "https://" + url.host;
    let body = await res.text();
    body = body.split(TARGET).join(publicUrl);
    if (isJs) body = (0, import_editor_navigation.default)(body);
    if (isHtml) {
      body = body.replace(/<head[^>]*>/, (m) => m + '<script src="/plus/early.js"><\/script>');
      const inject = '<link rel="stylesheet" href="/plus/skin.css"><script src="/plus/skin.js" defer><\/script>';
      body = body.replace("</head>", inject + "</head>");
    }
    const headers = cleanHeaders(res);
    headers.delete("content-length");
    return new Response(body, { status: res.status, headers });
  }
};

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
init_modules_watch_stub();
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
init_modules_watch_stub();
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-0qdkMU/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../.npm/_npx/32026684e21afda6/node_modules/wrangler/templates/middleware/common.ts
init_modules_watch_stub();
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-0qdkMU/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  RacingRooms,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
