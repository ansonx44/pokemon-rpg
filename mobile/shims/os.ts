export function hostname(): string {
  return 'Android-PokemonRPG';
}

export function tmpdir(): string {
  return '/tmp';
}

export function platform(): string {
  return 'android';
}

export function networkInterfaces(): Record<string, never[]> {
  return {};
}

export const EOL = '\n';

const osDefault = { hostname, tmpdir, platform, networkInterfaces, EOL };
export default osDefault;
