//! E296: Edge-Fenster für den Corsair Xeneon Edge (14,5″-Touch-Leiste, 2560 × 720 = 32:9, hochkant 720 × 2560).
//! Das Programm sucht den Bildschirm, der so flach ist, und legt das Fenster randlos genau darauf. Gibt es keinen,
//! öffnet es ein normales Fenster im Edge-Format – Leif zieht es dann selbst hinüber.

/// Ab diesem Seitenverhältnis (lange ÷ kurze Seite) gilt ein Bildschirm als Edge – 32:9 sind 3,56,
/// gewöhnliche Monitore (16:9, 21:9, 32:10) liegen unter 2,4.
pub const EDGE_VERHAELTNIS: f64 = 2.6;

/// Höchstens so viele Pixel hat die kurze Seite (physisch): der Edge hat 720 – große 32:9-Monitore (5120 × 1440,
/// 3840 × 1080) sind ebenso flach, aber viel höher und sollen nie als Edge gelten.
pub const EDGE_KURZ_MAX: u32 = 900;

/// Index des Bildschirms, der wie der Xeneon Edge aussieht (quer oder hochkant, Größen physisch). Bei mehreren gewinnt der flachste.
pub fn bildschirm_waehlen(groessen: &[(u32, u32)]) -> Option<usize> {
    let mut beste: Option<(usize, f64)> = None;
    for (i, &(b, h)) in groessen.iter().enumerate() {
        if b == 0 || h == 0 || b.min(h) > EDGE_KURZ_MAX {
            continue;
        }
        let v = b.max(h) as f64 / b.min(h) as f64;
        if v >= EDGE_VERHAELTNIS && beste.is_none_or(|(_, alt)| v > alt) {
            beste = Some((i, v));
        }
    }
    beste.map(|(i, _)| i)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn findet_den_edge_quer_und_hochkant() {
        assert_eq!(bildschirm_waehlen(&[(2560, 1440), (2560, 720)]), Some(1));
        assert_eq!(bildschirm_waehlen(&[(720, 2560), (3840, 2160)]), Some(0));
        // Größen kommen physisch (auch bei Windows-Skalierung 125 %)
        assert_eq!(bildschirm_waehlen(&[(1920, 1080), (2560, 720), (1920, 1200)]), Some(1));
    }

    #[test]
    fn normale_und_breite_monitore_sind_kein_edge() {
        assert_eq!(bildschirm_waehlen(&[(2560, 1440), (3440, 1440), (1366, 768)]), None);
        assert_eq!(bildschirm_waehlen(&[]), None);
        assert_eq!(bildschirm_waehlen(&[(0, 0)]), None);
    }

    #[test]
    fn grosse_32_zu_9_monitore_sind_kein_edge() {
        assert_eq!(bildschirm_waehlen(&[(5120, 1440), (2560, 720)]), Some(1));
        assert_eq!(bildschirm_waehlen(&[(3840, 1080)]), None);
    }

    #[test]
    fn der_flachste_gewinnt() {
        assert_eq!(bildschirm_waehlen(&[(2000, 700), (2560, 720)]), Some(1));
        assert_eq!(bildschirm_waehlen(&[(720, 2560), (2560, 720)]), Some(0)); // Gleichstand: der erste
    }
}
