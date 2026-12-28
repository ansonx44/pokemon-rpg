export function runInNewContext(): never {
  throw new Error('vm is not supported in mobile standalone mode');
}
const vmDefault = { runInNewContext };
export default vmDefault;
