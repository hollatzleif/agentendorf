// Unter Windows kein zusätzliches Konsolenfenster im fertigen Programm
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // E297: claude startet dieses Programm als Edgars MCP-Server – dann kein Fenster, keine Leiste, nur stdio
    if std::env::args().nth(1).as_deref() == Some("--edgar-mcp") {
        return agentendorf_lib::edgar::mcp::starten();
    }
    // E315, nur im Debug-Bau (test/haende-test.sh): Markiertes holen und einfügen ohne Fenster ausprobieren
    #[cfg(debug_assertions)]
    if std::env::args().nth(1).as_deref() == Some("--edgar-kreis-probe") {
        return agentendorf_lib::edgar::kreis::debug_probe();
    }
    agentendorf_lib::run()
}
