// Guardar como: api/math-tutor.js  (en la raíz del proyecto, junto a index.html)

// Modelo de Gemini. Si quieres gastar menos, prueba 'gemini-3.5-flash-lite'.
const MODELO = 'gemini-3.5-flash-lite';

const MAX_ECUACION = 300;          // caracteres máximos de una ecuación escrita
const MAX_IMAGEN = 1_500_000;      // tamaño máximo del texto base64 de la imagen

const INSTRUCCION = `Eres el Tutor Matemático IA de XIRO Studio.
Analiza la expresión matemática (ya sea texto o escrita a mano en la imagen).
Responde ÚNICAMENTE con un objeto JSON válido (sin bloques markdown) con esta estructura exacta:
{
  "esMatematica": true,
  "ecuacionDetectada": "la ecuación transcrita limpia",
  "resultado": "el resultado final corto (ej. x = 4)",
  "pasos": "1. Paso uno...\\n2. Paso dos...\\n3. Resultado final..."
}
Si en la imagen NO hay números, operaciones ni ecuaciones matemáticas (por ejemplo es solo un dibujo, garabato o figura geométrica), responde:
{ "esMatematica": false }
Escribe todo en español.`;

// Convierte la respuesta del modelo en objeto, aunque venga envuelta en ```json
function leerJSON(texto) {
  const limpio = texto.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(limpio);
}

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

    // --- Validación de lo que llega desde el navegador ---
    if (!ecuacion && !imagen) {
      return res.status(400).json({ error: 'Envía "ecuacion" o "imagen".' });
    }
    if (ecuacion && (typeof ecuacion !== 'string' || ecuacion.length > MAX_ECUACION)) {
      return res.status(400).json({ error: 'La ecuación es inválida o demasiado larga.' });
    }
    if (imagen && (typeof imagen !== 'string' || imagen.length > MAX_IMAGEN)) {
      return res.status(400).json({ error: 'La imagen es inválida o demasiado grande.' });
    }

    const parts = [{ text: INSTRUCCION }];

    if (ecuacion) {
      parts.push({ text: `Expresión a resolver y explicar paso a paso en español: ${ecuacion}` });
    }

    if (imagen) {
      const base64Data = imagen.replace(/^data:image\/\w+;base64,/, '');
      parts.push({ inlineData: { mimeType: 'image/png', data: base64Data } });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey          // la llave va en un header, no en la URL
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
        }),
        signal: AbortSignal.timeout(25000)  // corta si Gemini tarda más de 25 s
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Error en Gemini' });
    }

    const rawReply = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

    let parsed;
    try {
      parsed = leerJSON(rawReply);
    } catch {
      return res.status(502).json({ error: 'La IA no devolvió un JSON válido.' });
    }

    // Si los pasos llegan como lista, los volvemos texto
    if (Array.isArray(parsed.pasos)) parsed.pasos = parsed.pasos.join('\n');

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
