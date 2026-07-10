import fs from "fs";
import path from "path";
import { config } from "dotenv";

config(); // Load .env
// Polyfill import.meta.env for the Node test environment
(globalThis as any).import = { meta: { env: process.env } };

import { classifyFields } from "../src/agents/classify";
import type { DOMFieldMeta } from "../src/types/field";

interface GoldenField {
  label_text: string;
  input_type: string;
  expected_maps_to: string;
}

async function runTests() {
  const dataPath = path.join(process.cwd(), "tests", "golden-fields.json");
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8")) as GoldenField[];
  
  const fieldsToClassify: DOMFieldMeta[] = data.map((d, i) => ({
    field_id: `test_field_${i}`,
    label_text: d.label_text,
    input_type: d.input_type,
    section: "Testing",
    nearby_context: ""
  }));

  console.log(`Running Golden Tests on ${data.length} fields...`);
  
  try {
    const results = await classifyFields(fieldsToClassify);
    
    let correct = 0;
    const failures: any[] = [];
    
    for (let i = 0; i < data.length; i++) {
      const expected = data[i].expected_maps_to;
      const actualResult = results.find(r => r.field_id === fieldsToClassify[i].field_id);
      const actual = actualResult?.maps_to || "NOT_RETURNED";
      
      if (actual === expected) {
        correct++;
      } else {
        failures.push({
          label: data[i].label_text,
          expected,
          actual,
          confidence: actualResult?.confidence
        });
      }
    }
    
    const accuracy = (correct / data.length) * 100;
    
    console.log(`\n=== RESULTS ===`);
    console.log(`Total Fields: ${data.length}`);
    console.log(`Correct: ${correct}`);
    console.log(`Accuracy: ${accuracy.toFixed(2)}%`);
    
    if (failures.length > 0) {
      console.log(`\n--- Failures ---`);
      failures.forEach(f => {
        console.log(`❌ Label: "${f.label}" | Expected: ${f.expected} | Got: ${f.actual} (Confidence: ${f.confidence})`);
      });
    }
    
  } catch (err) {
    console.error("Test run failed:", err);
  }
}

runTests();
