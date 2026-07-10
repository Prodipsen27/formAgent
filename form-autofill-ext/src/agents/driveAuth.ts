export async function getAuthToken(interactive: boolean = true): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.identity) {
      return reject(new Error('chrome.identity API is not available in this context.'));
    }

    chrome.identity.getAuthToken({ interactive }, (token: any) => {
      if (chrome.runtime.lastError) {
        return reject(new Error(chrome.runtime.lastError.message));
      }
      if (token && typeof token === 'string') {
        resolve(token);
      } else if (token && token.token) {
        resolve(token.token);
      } else {
        reject(new Error('Auth failed: No token returned.'));
      }
    });
  });
}

export async function removeAuthToken(token: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.identity) {
      chrome.identity.removeCachedAuthToken({ token }, () => {
        resolve();
      });
    } else {
      resolve();
    }
  });
}
