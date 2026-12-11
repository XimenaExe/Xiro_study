export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const { ecuacion } = await req.json();
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json({ error: 'Falta configurar GEMINI_API_KEY en Netlify' }, { status: 500 });
    }

    const prompt = `Eres el tutor matemático de XIRO Studio. Resuelve y explica paso a paso de forma clara, breve y amigable en español esta expresión o ecuación: "${ecuacion}".
Responde ÚNICAMENTE en formato JSON válido con exactamente estas dos claves:
{
  "resultado": "el resultado final corto (ej. x = 4, o x1 = 2, x2 = -3)",
  "pasos": "explicación numerada paso a paso, clara y concisa"
}`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const data = await resp.json();
    const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return new Response(texto, {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return Response.json({ error: 'No se pudo consultar la IA' }, { status: 500 });
  }
};