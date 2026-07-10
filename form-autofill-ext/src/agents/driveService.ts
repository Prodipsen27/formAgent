import { getAuthToken, removeAuthToken } from "./driveAuth";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
}

export async function listDriveFiles(): Promise<DriveFile[]> {
  try {
    const token = await getAuthToken(true);
    
    // Fetch only pdfs or images for our use case, limiting to 20
    const query = encodeURIComponent("mimeType='application/pdf' or mimeType contains 'image/'");
    const response = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType)&pageSize=20`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        await removeAuthToken(token); // Clear invalid token
      }
      throw new Error(`Drive API error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.files || [];
  } catch (error) {
    console.error("Error listing Drive files:", error);
    throw error;
  }
}

export async function fetchDriveFile(fileId: string): Promise<Blob> {
  const token = await getAuthToken(false);
  
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    if (response.status === 401) {
      await removeAuthToken(token);
    }
    throw new Error(`Failed to fetch file content: ${response.statusText}`);
  }

  return response.blob();
}
