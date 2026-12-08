import { HEADERS, importMatrix } from "../domain/flow-import";

export function syntheticDataset() {
  const make = (
    name: string,
    source: string,
    target: string,
    exchange: string,
    protocol: string,
    middleware: string,
  ) => {
    const row = Array.from({ length: HEADERS.length }, () => "");
    Object.assign(row, {
      0: name,
      1: "Actif",
      3: source + (source === "Portail" ? " - Front" : " - Composant"),
      4: "DEMO_" + source,
      5: target + (target === "Portail" ? " - Front" : " - Composant"),
      6: "DEMO_" + target,
      7: protocol,
      9: middleware,
      10: exchange,
      12: "OAuth2",
      13: "Oui",
      16: "JSON",
      20: "12,5",
    });
    return row;
  };
  return importMatrix([
    [...HEADERS],
    make("Consultation", "Portail", "Dossiers", "S", "REST", ""),
    make("Notification", "Dossiers", "Notifications", "A", "JMS", "Broker fictif"),
    make("Référentiel", "Dossiers", "Référentiel", "S", "SOAP", ""),
    make("Retour", "Notifications", "Portail", "A", "REST", "Broker fictif"),
    make("Archivage", "Dossiers", "Stockage", "A", "SFTP", "Passerelle fictive"),
  ]);
}
