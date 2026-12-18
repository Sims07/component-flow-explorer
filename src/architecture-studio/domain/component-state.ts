export const componentStates = ["existing", "retiring", "modified"] as const;
export type ComponentState = (typeof componentStates)[number];

export function isComponentState(value: unknown): value is ComponentState {
  return componentStates.some((state) => state === value);
}

export function taggedComponentState(text: string): ComponentState | undefined {
  const value = text.normalize("NFC").toLocaleLowerCase("fr");
  if (
    /(?:^|[^\p{L}])(?:archivé[e]?|supprimé[e]?|retiré[e]?|à supprimer|à retirer|déprécié[e]?|obsolete|obsolète|deprecated)(?:$|[^\p{L}])/u.test(
      value,
    )
  )
    return "retiring";
  if (/(?:^|[^\p{L}])(?:modifié[e]?|à modifier)(?:$|[^\p{L}])/u.test(value)) return "modified";
  if (/^(?:existant[e]?|actif|actif en production|en service|validé[e]?)$/.test(value.trim())) return "existing";
  return undefined;
}
