// Local rooms live only for the lifetime of this process.
export function memoryStore() {
  const files=new Map();
  return {
    async get(key) { return files.has(key) ? JSON.parse(files.get(key)) : null; },
    async setJSON(key,value,options) {
      if (!options?.onlyIfNew) throw Error('Room snapshots are write-once');
      if (files.has(key)) return {modified:false};
      files.set(key,JSON.stringify(value));
      return {modified:true};
    },
    async list({prefix=''}={}) {
      return {blobs:[...files.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))};
    },
    async delete(key) { files.delete(key); }
  };
}
