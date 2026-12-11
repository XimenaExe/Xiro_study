export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en Vercel' });
  }

  try {
    const { ecuacion, imagen } = req.body || {};

    const instruccion = `Eres el Tutor Matemático IA de XIRO Studio.
Analiza la expresión matemática (ya sea texto o escrita a mano en la imagen).
Responde ÚNICAMENTE con un objeto JSON válido (sin bloques markdown \`\`\`) con esta estructura exacta:
{
  "esMatematica": true,
  "ecuacionDetectada": "la ecuación transcrita limpia",
  "resultado": "el resultado final corto (ej. x = 4)",
  "pasos": "1. Paso uno...\\n2. Paso dos...\\n3. Resultado final..."
}
Si en la imagen NO hay números, operaciones ni ecuaciones matemáticas (por ejemplo es solo un dibujo, garabato o figura geométrica), responde:
{ "esMatematica": false }`;

    const parts = [{ text: instruccion }];

    if (ecuacion) {
      parts.push({ text: `Expresión a resolver y explicar paso a paso en español: ${ecuacion}` });
    }

    if (imagen) {
      const base64Data = imagen.replace(/^data:image\/\w+;base64,/, '');
      parts.push({
        inlineData: { mimeType: 'image/png', data: base64Data }
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Error en Gemini' });
    }

    const rawReply = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawReply);

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
