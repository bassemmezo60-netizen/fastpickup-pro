// Supabase Edge Function: scan-waybill
// Extracts ONLY 4 fields from a shipping waybill photo using Google Gemini API.
// Deploy with: supabase functions deploy scan-waybill --no-verify-jwt=false
// Secret required: supabase secrets set GEMINI_API_KEY=...

import { GoogleGenAI, Type } from "npm:@google/genai@^3.6.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return new Response(JSON.stringify({ error: "imageBase64 is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY secret is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || "image/jpeg",
              data: cleanBase64,
            },
          },
          {
            text: "اقرأ بوليصة الشحن (Shipping Waybill) بدقة واستخرج 4 حقول فقط: رقم البوليصة، اسم العميل، العنوان، والمبلغ المطلوب تحصيله (COD). إذا لم يكن هناك مبلغ اجعله 0.",
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trackingNumber: { type: Type.STRING, description: "Tracking or waybill number" },
            customerName: { type: Type.STRING, description: "Recipient / customer full name" },
            address: { type: Type.STRING, description: "Delivery street address and city" },
            codAmount: { type: Type.NUMBER, description: "Cash on delivery amount as a number" },
          },
          required: ["trackingNumber", "customerName", "address", "codAmount"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    return new Response(
      JSON.stringify({
        trackingNumber: String(parsed.trackingNumber || ""),
        customerName: String(parsed.customerName || ""),
        address: String(parsed.address || ""),
        codAmount: Number(parsed.codAmount || 0),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
