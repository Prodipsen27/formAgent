export interface LLMProvider {
  name: string;
  invoke: (prompt: string) => Promise<string>;
  invokeStructured?: <T>(prompt: string, schema: any) => Promise<T>;
}
