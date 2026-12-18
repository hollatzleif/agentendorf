fn main() {
    // Eigene Befehle bekommen Berechtigungen „allow-<befehl>“ (Unterstriche → Bindestriche).
    // Ohne ausdrückliche Freigabe (Capability) kann keine Seite sie aufrufen.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
        "adresse_speichern",
        "adresse_lesen",
        "neu_verbinden",
        "melden",
        "zaehler_setzen",
        "schnell_schliessen",
        "glocke",
        "glocke_stopp",
        "edge_fenster",
        // E297: nur für das lokale Edgar-Fenster (capabilities/edgar.json)
        "edgar_stand",
        "edgar_neues",
        "edgar_senden",
        "edgar_stopp",
        "edgar_neu",
        "edgar_buehne",
        "edgar_koppeln",
        "edgar_entkoppeln",
        "edgar_dorf",
        "edgar_aktion",
        "edgar_dorf_zeigen",
        // E298: Edgars Hände am PC (nur Edgars Fenster)
        "edgar_erlauben",
        "edgar_freie_hand",
        "edgar_notaus",
        "edgar_protokoll",
        "edgar_pc_bild",
        "edgar_sperrliste",
        // E316: Programme „ohne Fragen“
        "edgar_dauer",
        // E310: Weg-Modus („Ich gehe“ / „Bin da“)
        "edgar_weg",
        // E311: Hinweise, Kopiertes, Sprechen
        "edgar_hinweis_weg",
        "edgar_ablage_weg",
        "edgar_sprechen",
        "edgar_sprechen_abbrechen",
        // E312: PC-Probe
        "edgar_pc_probe",
        // E313: Widgets im Käfig (Regal, Brücke, Erlauben, Selbstprüfung) und Links aus dem Chat
        "edgar_widgets",
        "edgar_widget",
        "edgar_widget_tun",
        "edgar_widget_erlauben",
        "edgar_widget_loeschen",
        "edgar_widget_probe",
        "edgar_kanarie",
        "edgar_link",
        // E314: Griffbrett
        "edgar_knopf",
        "edgar_knopf_entscheiden",
        "edgar_knopf_loeschen",
        // E315: Der Kreis
        "edgar_einfuegen",
        "edgar_update",
        "edgar_markiertes",
    ])))
    .expect("tauri-build");
}
