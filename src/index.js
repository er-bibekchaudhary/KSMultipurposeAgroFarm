const servicesQuery = `
  SELECT "Serviceid", "Name", "Description", "Description_np", "Icon", "Name_np"
  FROM "services"
  WHERE "Active" = 1
  ORDER BY "Serviceid"
`;

async function getActiveServices(env) {
  if (!env.DB) {
    return Response.json(
      { error: "The DB binding is not configured." },
      { status: 500 }
    );
  }

  try {
    const { results } = await env.DB.prepare(servicesQuery).all();
    if (!Array.isArray(results)) {
      throw new TypeError("D1 did not return a results array.");
    }

    return Response.json(
      { services: results },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to fetch active farm services from D1.", error);
    return Response.json(
      { error: "Unable to load farm activities." },
      { status: 500 }
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/services") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed." },
          { status: 405, headers: { Allow: "GET" } }
        );
      }

      return getActiveServices(env);
    }

    return env.ASSETS.fetch(request);
  },
};
