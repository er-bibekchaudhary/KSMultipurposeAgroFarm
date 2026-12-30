const servicesQuery = `
  SELECT "Serviceid", "Name", "Description", "Description_np", "Icon", "Name_np"
  FROM "services"
  WHERE "Active" = 1
  ORDER BY "Serviceid"
`;

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return Response.json(
      { error: "The DB binding is not configured." },
      { status: 500 }
    );
  }

  try {
    const { results } = await env.DB.prepare(servicesQuery).all();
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
