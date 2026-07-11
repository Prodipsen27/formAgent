export interface DigiLockerDocument {
  id: string;
  name: string;
  type: string;
}

// Mocked DigiLocker documents
const MOCK_DOCS: DigiLockerDocument[] = [
  { id: "aadhaar_1", name: "Aadhaar Card", type: "Aadhaar" },
  { id: "pan_1", name: "PAN Card", type: "PAN" },
  { id: "marksheet_1", name: "Class XII Marksheet", type: "Marksheet" }
];

export async function authenticateDigiLocker(): Promise<boolean> {
  // Simulate OAuth delay
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(true);
    }, 1000);
  });
}

export async function listDigiLockerDocs(): Promise<DigiLockerDocument[]> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(MOCK_DOCS);
    }, 500);
  });
}

export async function fetchDigiLockerDoc(docId: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      let mockContent = "";
      if (docId === "aadhaar_1") {
        mockContent = `Government of India
Aadhaar Number: 1234 5678 9012
Name: Jane Doe
DOB: 15/08/1990
Gender: Female
Father's Name: John Doe
Mobile Number: 9876543210
Email Address: jane.doe@example.com
Permanent Address: 123 Main St, New Delhi
State: Delhi
District: New Delhi
City: New Delhi
PIN Code: 110001`;
      } else if (docId === "pan_1") {
        mockContent = `Income Tax Department
PAN: ABCDE1234F
Name: Jane Doe
Father's Name: John Doe
Mother's Name: Mary Doe
DOB: 15/08/1990
Marital Status: Single
Nationality: Indian
Category: General`;
      } else if (docId === "marksheet_1") {
        mockContent = "Central Board of Secondary Education\nStudent: Jane Doe\nRoll No: 9876543\nMarks:\nMaths: 95\nPhysics: 92\nChemistry: 88";
      } else {
        return reject(new Error("Document not found"));
      }

      // Convert our mock text to a plain text blob (since we only need the text in the extraction pipeline anyway)
      // If we wanted to be perfectly analogous, we'd mock a PDF blob, but text blob is fine for the pipeline if we handle it
      // Actually, let's just make it a text blob and modify the pipeline to handle text files or just bypass PDF extraction if it's already text.
      // Wait, our local files are PDFs/Images. Let's make this a text file, and in `App.tsx` processDocument, check type.
      
      const blob = new Blob([mockContent], { type: "text/plain" });
      resolve(blob);
    }, 1500);
  });
}
