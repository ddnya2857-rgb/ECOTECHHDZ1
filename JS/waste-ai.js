const CATEGORY_MAP = [
  { keywords: ["pet", "plastic", "بلاستيك", "قارورة", "عبوة"], category: "بلاستيك", sub: "بلاستيك قابل للفرز" },
  { keywords: ["iron", "steel", "حديد", "خردة", "صلب"], category: "حديد", sub: "معادن حديدية" },
  { keywords: ["copper", "نحاس", "كابل"], category: "نحاس", sub: "نحاس مصنّف" },
  { keywords: ["alu", "ألمنيوم", "علب"], category: "ألمنيوم", sub: "ألمنيوم خفيف" },
  { keywords: ["paper", "cardboard", "ورق", "كرتون"], category: "ورق وكرتون", sub: "كرتون / ورق جاف" },
  { keywords: ["glass", "زجاج", "قوارير"], category: "زجاج", sub: "زجاج شفاف أو ملون" },
  { keywords: ["oil", "زيت", "زيوت"], category: "زيوت مستعملة", sub: "زيوت تحتاج احتواء آمن" },
  { keywords: ["textile", "قماش", "منسوجات"], category: "منسوجات", sub: "ألياف ومنسوجات" }
];

export function suggestWasteCategoryFromFile(file, currentNotes = "") {
  if (!file) {
    return {
      category: "بلاستيك",
      subCategory: "يتطلب معاينة ميدانية",
      confidence: "مبدئي",
      source: "fallback"
    };
  }

  const hay = `${file.name || ""} ${currentNotes || ""}`.toLowerCase();
  for (const rule of CATEGORY_MAP) {
    if (rule.keywords.some((k) => hay.includes(k))) {
      return {
        category: rule.category,
        subCategory: rule.sub,
        confidence: "متوسط (حسب الاسم/الوصف)",
        source: "heuristic"
      };
    }
  }

  return {
    category: "نفايات عضوية / نباتية",
    subCategory: "يُفضّل التحقق بالصورة أو Gemini عبر خادم وسيط",
    confidence: "منخفض — راجع يدوياً",
    source: "heuristic"
  };
}

export async function classifyWithBackendProxy(endpointUrl, base64Image, mimeType) {
  const res = await fetch(endpointUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64: base64Image, mimeType })
  });
  if (!res.ok) throw new Error("فشل الاتصال بخدمة التصنيف");
  return res.json();
}

