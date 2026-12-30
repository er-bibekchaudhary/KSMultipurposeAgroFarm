const activeServicesQuery = `
  SELECT rowid AS "rowid", "Serviceid", "Name", "Description", "Description_np", "Icon", "Name_np"
  FROM "services"
  WHERE "Active" = 1
  ORDER BY rowid
`;

const allServicesQuery = `
  SELECT rowid AS "rowid", "Name", "Description", "Active", "Description_np", "Icon", "Name_np"
  FROM "services"
  ORDER BY rowid
`;

const sessionCookieName = "__Host-ksfarm_admin";
const sessionDurationSeconds = 8 * 60 * 60;
const textEncoder = new TextEncoder();

function jsonResponse(body, status, headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(body, { status: status || 200, headers: responseHeaders });
}

function sameOriginRequest(request) {
  return request.headers.get("Origin") === new URL(request.url).origin;
}

function isAdminAuthConfigured(env) {
  return typeof env.ADMIN_PASSWORD === "string"
    && env.ADMIN_PASSWORD.length >= 16
    && typeof env.ADMIN_SESSION_SECRET === "string"
    && env.ADMIN_SESSION_SECRET.length >= 32;
}

async function passwordMatches(providedPassword, expectedPassword) {
  const providedDigest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", textEncoder.encode(providedPassword))
  );
  const expectedDigest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", textEncoder.encode(expectedPassword))
  );
  let difference = 0;
  for (let index = 0; index < providedDigest.length; index += 1) {
    difference |= providedDigest[index] ^ expectedDigest[index];
  }
  return difference === 0;
}

function encodeBase64Url(bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function importSessionKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function createSessionToken(secret) {
  const payload = encodeBase64Url(
    textEncoder.encode(JSON.stringify({
      sub: "admin",
      exp: Math.floor(Date.now() / 1000) + sessionDurationSeconds
    }))
  );
  const key = await importSessionKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, textEncoder.encode(payload))
  );
  return payload + "." + encodeBase64Url(signature);
}

function readSessionCookie(request) {
  const cookies = (request.headers.get("Cookie") || "").split(";");
  const prefix = sessionCookieName + "=";
  const cookie = cookies.map((value) => value.trim()).find((value) => value.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : "";
}

async function hasValidSession(request, secret) {
  const token = readSessionCookie(request);
  if (!token || token.length > 2048) {
    return false;
  }

  try {
    const separator = token.indexOf(".");
    if (separator < 1 || token.indexOf(".", separator + 1) !== -1) {
      return false;
    }

    const payload = token.slice(0, separator);
    const signature = decodeBase64Url(token.slice(separator + 1));
    const key = await importSessionKey(secret);
    const verified = await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      textEncoder.encode(payload)
    );
    if (!verified) {
      return false;
    }

    const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
    return claims.sub === "admin"
      && Number.isSafeInteger(claims.exp)
      && claims.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

async function handleAdminLogin(request, env) {
  if (!sameOriginRequest(request)) {
    return jsonResponse({ error: "Forbidden." }, 403);
  }
  if (!isAdminAuthConfigured(env)) {
    return jsonResponse({ error: "Admin login is not configured." }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  if (!body || typeof body.password !== "string" || body.password.length > 1024) {
    return jsonResponse({ error: "Invalid password." }, 400);
  }
  if (!(await passwordMatches(body.password, env.ADMIN_PASSWORD))) {
    return jsonResponse({ error: "Invalid password." }, 401);
  }

  const token = await createSessionToken(env.ADMIN_SESSION_SECRET);
  const cookie = sessionCookieName + "=" + token
    + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + sessionDurationSeconds;
  return jsonResponse(
    { authenticated: true },
    200,
    { "Set-Cookie": cookie }
  );
}

async function handleAdminSession(request, env) {
  if (!isAdminAuthConfigured(env)) {
    return jsonResponse({ error: "Admin login is not configured." }, 503);
  }
  if (!(await hasValidSession(request, env.ADMIN_SESSION_SECRET))) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }
  return jsonResponse({ authenticated: true }, 200);
}

async function handleAdminServices(request, env) {
  if (!isAdminAuthConfigured(env)) {
    return jsonResponse({ error: "Admin login is not configured." }, 503);
  }
  if (!(await hasValidSession(request, env.ADMIN_SESSION_SECRET))) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: "The DB binding is not configured." }, 500);
  }

  if (request.method === "GET") {
    try {
      const { results } = await env.DB.prepare(allServicesQuery).all();
      if (!Array.isArray(results)) {
        throw new TypeError("D1 did not return a results array.");
      }
      return jsonResponse({ services: results }, 200);
    } catch (error) {
      console.error("Failed to fetch services for the admin panel.", error);
      return jsonResponse({ error: "Unable to load farm activities." }, 500);
    }
  }

  if (request.method !== "POST" && request.method !== "PUT" && request.method !== "DELETE") {
    return jsonResponse(
      { error: "Method not allowed." },
      405,
      { Allow: "GET, POST, PUT, DELETE" }
    );
  }
  if (!sameOriginRequest(request)) {
    return jsonResponse({ error: "Forbidden." }, 403);
  }

  let service;
  try {
    service = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  try {
    if (request.method === "DELETE") {
      if (
        !service
        || !Number.isSafeInteger(service.rowid)
        || service.rowid < 1
      ) {
        return jsonResponse({ error: "Invalid activity ID." }, 400);
      }

      const matchCount = await getServiceMatchCount(env, service.rowid);
      if (matchCount === 0) {
        return jsonResponse({ error: "Activity not found." }, 404);
      }
      if (matchCount !== 1) {
        return jsonResponse({ error: "Activity ID must identify exactly one row." }, 409);
      }

      const result = await env.DB
        .prepare('DELETE FROM "services" WHERE rowid = ?')
        .bind(service.rowid)
        .run();
      if (!result.success || result.meta.changes !== 1) {
        throw new Error("D1 did not delete exactly one activity.");
      }
      return jsonResponse({ deleted: true }, 200);
    }

    if (
      !service
      || Array.isArray(service)
      || typeof service.Name !== "string"
      || service.Name.length > 200
      || typeof service.Name_np !== "string"
      || service.Name_np.length > 200
      || typeof service.Description !== "string"
      || service.Description.length > 10000
      || typeof service.Description_np !== "string"
      || service.Description_np.length > 10000
      || typeof service.Icon !== "string"
      || service.Icon.length > 100
      || typeof service.Active !== "boolean"
      || (!service.Name.trim() && !service.Name_np.trim())
      || (request.method === "PUT" && (
        !Number.isSafeInteger(service.rowid) || service.rowid < 1
      ))
    ) {
      return jsonResponse({ error: "Invalid service data." }, 400);
    }

    if (request.method === "POST") {
      const result = await env.DB
        .prepare(`
          INSERT INTO "services"
            ("Name", "Description", "Active", "Description_np", "Icon", "Name_np")
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .bind(
          service.Name,
          service.Description,
          service.Active ? 1 : 0,
          service.Description_np,
          service.Icon,
          service.Name_np
        )
        .run();
      if (!result.success || result.meta.changes !== 1) {
        throw new Error("D1 did not create exactly one activity.");
      }
      return jsonResponse({ created: true }, 201);
    }

    const matchCount = await getServiceMatchCount(env, service.rowid);
    if (matchCount === 0) {
      return jsonResponse({ error: "Activity not found." }, 404);
    }
    if (matchCount !== 1) {
      return jsonResponse({ error: "Activity ID must identify exactly one row." }, 409);
    }

    const result = await env.DB
      .prepare(`
        UPDATE "services"
        SET "Name" = ?, "Description" = ?, "Active" = ?,
            "Description_np" = ?, "Icon" = ?, "Name_np" = ?
        WHERE rowid = ?
      `)
      .bind(
        service.Name,
        service.Description,
        service.Active ? 1 : 0,
        service.Description_np,
        service.Icon,
        service.Name_np,
        service.rowid
      )
      .run();

    if (!result.success || result.meta.changes !== 1) {
      throw new Error("D1 did not update exactly one activity.");
    }
    return jsonResponse({ updated: true }, 200);
  } catch (error) {
    console.error("Failed to modify a farm service.", error);
    return jsonResponse({ error: "Unable to modify this activity." }, 500);
  }
}

async function getServiceMatchCount(env, rowid) {
  const match = await env.DB
    .prepare('SELECT COUNT(*) AS "matches" FROM "services" WHERE rowid = ?')
    .bind(rowid)
    .first();
  return match ? Number(match.matches) : 0;
}

async function handleAdminApi(request, env, pathname) {
  if (pathname === "/api/admin/login") {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "POST" });
    }
    return handleAdminLogin(request, env);
  }

  if (pathname === "/api/admin/session") {
    if (request.method !== "GET") {
      return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "GET" });
    }
    return handleAdminSession(request, env);
  }

  if (pathname === "/api/admin/logout") {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "POST" });
    }
    if (!sameOriginRequest(request)) {
      return jsonResponse({ error: "Forbidden." }, 403);
    }
    return jsonResponse(
      { authenticated: false },
      200,
      { "Set-Cookie": sessionCookieName + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" }
    );
  }

  if (pathname === "/api/admin/services") {
    if (!["GET", "POST", "PUT", "DELETE"].includes(request.method)) {
      return jsonResponse(
        { error: "Method not allowed." },
        405,
        { Allow: "GET, POST, PUT, DELETE" }
      );
    }
    return handleAdminServices(request, env);
  }

  return jsonResponse({ error: "Not found." }, 404);
}

async function getActiveServices(env) {
  if (!env.DB) {
    return jsonResponse({ error: "The DB binding is not configured." }, 500);
  }

  try {
    const { results } = await env.DB.prepare(activeServicesQuery).all();
    if (!Array.isArray(results)) {
      throw new TypeError("D1 did not return a results array.");
    }
    return jsonResponse({ services: results }, 200);
  } catch (error) {
    console.error("Failed to fetch active farm services from D1.", error);
    return jsonResponse({ error: "Unable to load farm activities." }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/admin/")) {
      return handleAdminApi(request, env, url.pathname);
    }
    if (url.pathname === "/api/services") {
      if (request.method !== "GET") {
        return jsonResponse(
          { error: "Method not allowed." },
          405,
          { Allow: "GET" }
        );
      }
      return getActiveServices(env);
    }

    return env.ASSETS.fetch(request);
  },
};
