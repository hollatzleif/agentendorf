// Unter Windows kein zusätzliches Konsolenfenster im fertigen Programm
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // E297: claude startet dieses Programm als Edgars MCP-Server – dann kein Fenster, keine Leiste, nur stdio
    if std::env::args().nth(1).as_deref() == Some("--edgar-mcp") {
        return agentendorf_lib::edgar::mcp::starten();
    }
    agentendorf_lib::run()
}
