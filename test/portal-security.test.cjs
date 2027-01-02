const test = require("node:test");
const assert = require("node:assert/strict");
const { permitsPortalRequest } = require("../src/portal-security.cjs");
const { patchResponse, TARGET } = require("../src/portal.cjs");
const origin = "https://proxy.example";

test("portal mutations require same-origin browser evidence before rewriting", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
        assert.ok(permitsPortalRequest(method, origin, origin));
        assert.ok(permitsPortalRequest(method, origin, null, origin + "/page"));
        assert.ok(permitsPortalRequest(method, origin, null, null, "same-origin"));
        assert.ok(!permitsPortalRequest(method, origin));
        assert.ok(!permitsPortalRequest(method, origin, null, "invalid"));
        assert.ok(!permitsPortalRequest(method, origin, origin, null, "same-site"));
        for (const other of ["null", "https://other.example", "http://proxy.example", origin + ":444"]) {
            assert.ok(!permitsPortalRequest(method, origin, other, origin + "/"));
            assert.ok(!permitsPortalRequest(method, origin, null, other + "/"));
        }
    }
    assert.ok(permitsPortalRequest("GET", origin, null, null, "cross-site"));
    assert.ok(permitsPortalRequest("HEAD", origin));
});

test("portal responses restrict framing and do not grant cross-origin reads", async () => {
    for (const policy of ["", "frame-ancestors 'none'"]) {
        const upstream = new Response(null, { headers: {
            "Access-Control-Allow-Origin": "https://other.example",
            "Access-Control-Allow-Credentials": "true",
            "Content-Security-Policy": policy,
        } });
        const { headers } = await patchResponse(upstream, TARGET, origin);
        assert.equal(headers.get("content-security-policy"), policy || "frame-ancestors 'self'");
        assert.equal(headers.get("x-frame-options"), "SAMEORIGIN");
        assert.equal(headers.get("x-content-type-options"), "nosniff");
        assert.ok(!headers.has("access-control-allow-origin"));
        assert.ok(!headers.has("access-control-allow-credentials"));
    }
});
