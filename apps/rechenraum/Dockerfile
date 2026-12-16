# syntax=docker/dockerfile:1
# Rechenraum: pdflatex + Python zum Rechnen, ohne Netz und ohne Vault. Bauen aus dem Repo-Wurzelverzeichnis:
#   docker build -f apps/rechenraum/Dockerfile .
#
# E190: Dazu die Umwandlung fremder Dateien (/umwandeln in runner.py): ffmpeg (Audio/Video), whisper.cpp mit kleinem
# Modell (Sprachnachrichten → Text, nur CPU, ohne Netz), tesseract (Scans), rsvg-convert (SVG), heif-convert (iPhone-
# Fotos), catdoc (alte .doc/.ppt), xlrd (alte .xls), olefile (Outlook-.msg), Pillow (Bilder). Office/ODF, Mail, Archive
# und HTML liest runner.py mit der Standardbibliothek. Kein LibreOffice (≈ 500 MB) – Folien gibt es nur als Text.
# Zum ERZEUGEN von Dateien (Agenten legen sie mit rechenraum_ablegen ab): python-docx, openpyxl, XlsxWriter, python-pptx,
# odfpy, Pillow, matplotlib – Word, Excel, PowerPoint, OpenDocument, Bilder, Diagramme.
# E199 – feste Werkzeuge (dorfwerk.py über /werkzeug): pypdf (PDF bearbeiten), Ghostscript (PDF verkleinern), Graphviz
# (Diagramme), segno (QR-Codes), genanki (Anki-Pakete), DuckDB + pandas (Datenabfragen). Mermaid bräuchte Chromium – nicht drin.
# E212 – Handschrift (handschrift.py, nur NumPy + rsvg-convert) mit den Gewichten aus /opt/handschrift; E213 Formeln und
# Tabellen von Hand (handformel.py + hershey/glyphen.json, Hershey-Einstrichzeichen).
# E217: handbewegung.py schreibt jeden Strich mit einem Bewegungsmodell (Sigma-Lognormal) neu – nur NumPy.
# E273: Parakeet v3 (sprache.py über sherpa-onnx) schreibt Gesprochenes ab, whisper bleibt als Rückfall.
# E281: Maia (lc0 + Gewichte 1100–1900) – menschenähnlicher Schachgegner, /schach/maia in runner.py.

# ---- whisper.cpp (Transkription) – feste Version, Modell mit Prüfsumme ------------------------------------------------
# Gebaut für x86-64 mit AVX2/FMA (jede Server-CPU seit 2013); ohne AVX2 wäre es ~10× langsamer. Fehlt AVX2 auf dem Server,
# meldet die Umwandlung „Transkription fehlgeschlagen“ – alles andere läuft weiter.
FROM debian:bookworm-slim AS whisper
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake git curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch v1.8.7 https://github.com/ggml-org/whisper.cpp /src \
    && cmake -S /src -B /bau -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF \
         -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
         -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DWHISPER_BUILD_EXAMPLES=ON \
    && cmake --build /bau -j"$(nproc)" --target whisper-cli \
    && install -m 755 /bau/bin/whisper-cli /whisper-cli
# python-pptx gibt es in Debian 12 nicht: reines Python, feste Version, ohne Abhängigkeiten (lxml, Pillow, XlsxWriter kommen aus apt)
RUN apt-get update && apt-get install -y --no-install-recommends python3-pip && rm -rf /var/lib/apt/lists/* \
    && pip3 install --no-cache-dir --break-system-packages --no-deps --target /pptx python-pptx==0.6.23
# E199: reine Python-Pakete (bzw. ein fertiges Wheel für Python 3.11) mit fester Version UND Prüfsumme, ohne Abhängigkeiten
# aus dem Netz nachzuziehen (PyYAML für genanki kommt aus apt). Debian 12 hat genanki, duckdb und aktuelles pypdf nicht.
# E229: scikit-learn (Uni: Machine Learning, inkl. Datensätze wie load_wine) – braucht numpy ≥ 1.24.1 und scipy ≥ 1.10.0, die
# Debian 12 mitbringt (1.24.2 / 1.10.1); joblib (+ cloudpickle, seit joblib 1.6 nicht mehr eingebaut), threadpoolctl und narwhals sind reine Python-Pakete.
RUN printf '%s\n' \
      'pypdf==7.1.1 --hash=sha256:04c5680d4b4cfa04ab505b09393fc949860c34a4dad6565284d11a2f5c3ce8b1' \
      'segno==1.6.6 --hash=sha256:28c7d081ed0cf935e0411293a465efd4d500704072cdb039778a2ab8736190c7' \
      'genanki==0.13.1 --hash=sha256:65b59434008588a1213b940474d1aca8cca83243af6fc0e26200b560efe4d9e3' \
      'chevron==0.14.0 --hash=sha256:fbf996a709f8da2e745ef763f482ce2d311aa817d287593a5b990d6d6e4f0443' \
      'cached-property==2.0.1 --hash=sha256:f617d70ab1100b7bcf6e42228f9ddcb78c676ffa167278d9f730d1c2fba69ccb' \
      'frozendict==2.5.1 --hash=sha256:b6e602e286b912beca1e12615f50eda6c74646b440c8cfde34221adee6c98c5e' \
      'duckdb==2.0.0 --hash=sha256:5a3601121c7cc50d0b70412995634682fafcb58a0156d5d663dfd0b3bbe30a33' \
      'scikit-learn==1.9.1 --hash=sha256:52a0703bbc07ad27f560fa63fa68e4c54dd735bfbbf65b4dd3c225dc7547b6df' \
      'joblib==1.6.0 --hash=sha256:3dbbf9f6e4b592a2357b854608e980fe6390d131d7a82f011a377ef2ebef7aba' \
      'threadpoolctl==3.8.0 --hash=sha256:f1b49c82704d50f13ffae019c727b0fa4f6791a58f48f06a09c45face1be66da' \
      'narwhals==2.29.0 --hash=sha256:1c69b3dc30240f6e848c5a673cafc86affa44184ecce721e25b7194663ad10dc' \
      'cloudpickle==3.1.3 --hash=sha256:1654f4f18e416447210a63c5c25a135d65a292156aa5fa519dfa4baf7726dddb' \
      'pymupdf==2.2 --hash=sha256:62f4e616192d86419f94ce59c9de498e5f735c682908488c1305f4acec8b0dc0' \
      > /tmp/dorfwerk.txt \
    && pip3 install --no-cache-dir --break-system-packages --no-deps --only-binary=:all: --require-hashes \
         --target /dorfwerk -r /tmp/dorfwerk.txt \
    && rm -rf /dorfwerk/bin /tmp/dorfwerk.txt
# „base“ quantisiert (57 MB): auf einem CPU-Kern etwa 2–4× schneller als Echtzeit, Deutsch brauchbar
RUN curl -fsSL -o /ggml-base-q5_1.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin \
    && echo "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898  /ggml-base-q5_1.bin" | sha256sum -c -

# E198 – Bildbearbeitung (/bild in runner.py): onnxruntime (MIT, nur CPU, braucht nur numpy) und zwei kleine Modelle mit
# Prüfsumme – „Hintergrund entfernen“ (U²-Net u2netp, 4,6 MB, Apache-2.0, aus den rembg-Releases) und „Hochskalieren“
# (Real-ESRGAN general-x4v3, 4,8 MB, BSD-3-Clause, ONNX-Fassung von Qualcomm AI Hub). Ist eine Quelle nicht erreichbar, baut
# das Image trotzdem (der Runner meldet dann ehrlich „Modell fehlt“); eine falsche Prüfsumme bricht den Bau ab.
RUN pip3 install --no-cache-dir --break-system-packages --no-deps --target /ort onnxruntime==1.19.2 && mkdir /bild
RUN if curl -fsSL -o /bild/u2netp.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx; then \
      echo "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8  /bild/u2netp.onnx" | sha256sum -c -; \
    else echo "WARNUNG: u2netp nicht geladen – Hintergrund entfernen fehlt in diesem Image"; rm -f /bild/u2netp.onnx; fi
# E292: IS-Net „isnet-general-use“ (176 MB, Apache-2.0, rembg-Releases) – stellt sauberer frei als u2netp (das bleibt als Rückfall)
RUN if curl -fsSL -o /bild/isnet-general-use.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx; then \
      echo "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a  /bild/isnet-general-use.onnx" | sha256sum -c -; \
    else echo "WARNUNG: IS-Net nicht geladen – Hintergrund entfernen nimmt u2netp"; rm -f /bild/isnet-general-use.onnx; fi
RUN if curl -fsSL -o /tmp/esr.zip https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_general_x4v3/releases/v0.67.0/real_esrgan_general_x4v3-onnx-float.zip; then \
      echo "4f3619c89eb0727ff9170b977578d160fa4d696680a0cac4c7f870b52973033b  /tmp/esr.zip" | sha256sum -c - \
      && python3 -m zipfile -e /tmp/esr.zip /tmp/esr \
      && cp /tmp/esr/real_esrgan_general_x4v3-onnx-float/real_esrgan_general_x4v3_onnx/real_esrgan_general_x4v3.onnx \
            /tmp/esr/real_esrgan_general_x4v3-onnx-float/real_esrgan_general_x4v3_onnx/real_esrgan_general_x4v3.data /bild/ \
      && echo "ca44c913c9669c5e656d25bc900da6856e828b98422c17f31ddec69d99b331a0  /bild/real_esrgan_general_x4v3.onnx" | sha256sum -c - \
      && echo "512d0ec9940c2e9d85d27f2952f12a0b77b7841dc22df4ce9f3ea458bc98f37f  /bild/real_esrgan_general_x4v3.data" | sha256sum -c -; \
    else echo "WARNUNG: Real-ESRGAN nicht geladen – Hochskalieren fehlt in diesem Image"; fi

# E273 – Spracherkennung Parakeet TDT v3 (NVIDIA, CC-BY-4.0, int8-Export des sherpa-onnx-Projekts) über sherpa-onnx (Apache-2.0,
# Wheel bringt seine eigene libonnxruntime mit – getrennt von /ort, beides lädt nie derselbe Prozess) + Silero-VAD (MIT) zum
# Schneiden an Sprechpausen. Feste Versionen und Prüfsummen. Fehlt das Modell, baut das Image trotzdem – dann schreibt whisper ab.
RUN apt-get update && apt-get install -y --no-install-recommends bzip2 && rm -rf /var/lib/apt/lists/* \
    && printf '%s\n' \
      'sherpa-onnx==2.0.3 --hash=sha256:7e2a534057b52ba9a3c7f6c533375b58965e9e4c59c028573190e73d3df2952b' \
      'sherpa-onnx-core==2.0.3 --hash=sha256:3c4e54ed9ac03ef8cc9b7340dc18a1203017bdd0e4ecc9923562560006d881e0' \
      > /tmp/sherpa.txt \
    && pip3 install --no-cache-dir --break-system-packages --no-deps --only-binary=:all: --require-hashes \
         --python-version 3.11 --platform manylinux2014_x86_64 --target /sherpa -r /tmp/sherpa.txt \
    && rm -rf /sherpa/bin /tmp/sherpa.txt && mkdir /parakeet
# Parakeet einzeln von Hugging Face mit FESTER Revision (E298: das GitHub-Archiv wurde am 14.12. mit
# neuem Encoder neu gepackt – eine Revision ändert sich nie). Gleiche Bytes und Prüfsummen wie seit E273.
RUN R=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models; \
    H=https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/ed5d745623472f97cfc2e6c2916ee248798fc5a8; \
    cd /parakeet; \
    if curl -fsSL -o encoder.int8.onnx "$H/encoder.int8.onnx" && curl -fsSL -o decoder.int8.onnx "$H/decoder.int8.onnx" \
       && curl -fsSL -o joiner.int8.onnx "$H/joiner.int8.onnx" && curl -fsSL -o tokens.txt "$H/tokens.txt" \
       && curl -fsSL -o LIZENZ-README.md "$H/README.md" && curl -fsSL -o probe-de.wav "$H/test_wavs/de.wav" \
       && curl -fsSL -o silero_vad.onnx "$R/silero_vad.onnx"; then \
      printf '%s\n' \
        "1afbe69c1ffdabee94755f42e4daf1d93549131a3da11356bda84fcef0f2c479  encoder.int8.onnx" \
        "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5  decoder.int8.onnx" \
        "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98  joiner.int8.onnx" \
        "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d  tokens.txt" \
        "701a3375e3fe77308d280c673d34146162d2f1602b44f97d99086e3f537a1119  LIZENZ-README.md" \
        "36d3c4845b9808a1656a2a2e92d884590e2db94389e6fe559643291ae0cd3710  probe-de.wav" \
        "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6  silero_vad.onnx" | sha256sum -c - \
      && printf '%s\n' "Parakeet TDT 0.6B v3 – NVIDIA, https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3" \
        "Lizenz: CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Verändert: ONNX-Export und int8-Quantisierung durch das" \
        "sherpa-onnx-Projekt (k2-fsa). Silero VAD – MIT, https://github.com/snakers4/silero-vad" > /parakeet/LIZENZ; \
    else echo "WARNUNG: Parakeet nicht geladen – Transkription läuft mit whisper"; rm -rf /parakeet/*; fi

# E212 Handschrift (handschrift.py): Gewichte des Graves-Modells aus X-rayLaser/pytorch-handwriting-synthesis-toolkit
# (MIT, © 2021 Evgenii Dolotov; trainiert auf IAM-OnDB) – fester Commit, Prüfsummen. Kein PyTorch: handschrift.py liest
# model.pt selbst (nur NumPy). Fehlt die Quelle, baut das Image trotzdem (Werkzeug meldet „Modell fehlt“).
RUN mkdir /handschrift && Q=https://raw.githubusercontent.com/X-rayLaser/pytorch-handwriting-synthesis-toolkit/899e9432dfe0998ba2ef31582d11c2d5f24a5185 \
    && if curl -fsSL -o /handschrift/model.pt "$Q/checkpoints/Epoch_56/model.pt" \
         && curl -fsSL -o /handschrift/meta.json "$Q/checkpoints/Epoch_56/meta.json" \
         && curl -fsSL -o /handschrift/LICENSE "$Q/LICENSE"; then \
      echo "e5eddd9f771ef1f0414909e61f173e88f293a35cb4c99cf359ac296552349e43  /handschrift/model.pt" | sha256sum -c - \
      && echo "00c383051895af5a091743652597dc4a9c456c70d07ec7ca51a96fcad6e6f70c  /handschrift/meta.json" | sha256sum -c - \
      && echo "f41b79c57cec88a12132c678006fec1844470a9232471d21371ad21d5a91087e  /handschrift/LICENSE" | sha256sum -c -; \
    else echo "WARNUNG: Handschrift-Modell nicht geladen – handschrift_schreiben fehlt in diesem Image"; rm -f /handschrift/*; fi

# ---- E281: Maia – lc0 (Leela Chess Zero, GPL-3) mit den Maia-Gewichten (CSSLab, GPL-3) ------------------------------
# Feste Version (Tag + Commit geprüft), nur CPU über OpenBLAS, ohne native Optimierung (läuft auf jeder x86-64-CPU).
# Gewichte mit Prüfsumme; Lizenztext und Quellen liegen bei (/opt/maia/LIZENZ-GPL3.txt, QUELLEN.txt).
FROM debian:bookworm-slim AS maiabau
ARG LC0_TAG=v0.32.1
ARG LC0_COMMIT=fd71a2d921b689c5f479d3227c3806c8e272d9c5
ARG LCZERO_COMMON_COMMIT=b326b154221a6eb91977bdccf11d6f89e8547875
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl git g++ meson ninja-build pkg-config python3 \
      zlib1g-dev libopenblas-dev libeigen3-dev \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch ${LC0_TAG} --recurse-submodules --shallow-submodules \
      https://github.com/LeelaChessZero/lc0.git /src/lc0 \
    && test "$(git -C /src/lc0 rev-parse HEAD)" = "${LC0_COMMIT}" \
    && test "$(git -C /src/lc0/libs/lczero-common rev-parse HEAD)" = "${LCZERO_COMMON_COMMIT}"
WORKDIR /src/lc0
RUN meson setup build --buildtype=release -Dnative_arch=false -Dgtest=false -Dlc0=true \
      -Dblas=true -Dopenblas=true -Dispc=false -Donnx=false -Dplain_cuda=false -Dcudnn=false \
      -Dopencl=false -Ddnnl=false -Donednn=false -Dmkl=false -Dxla=false \
    && ninja -C build lc0 && strip build/lc0 \
    && install -D -m 0755 build/lc0 /opt/maia/lc0 \
    && install -m 0644 COPYING /opt/maia/LIZENZ-GPL3.txt
RUN set -e; cd /opt/maia; \
    for e in \
      "maia-1100 e1cf1cd0c96b8a4fa6a275f4b9fd54ed1ffebf9fe44641b9fceded310e9619c4" \
      "maia-1200 ead4ba953f233ae732999ebc1e2b675378148527ebcfad2f0acbc5e4c224d98e" \
      "maia-1300 36195f87bf4761834baa0bf87472b18509a7261a9d7d6f1a8443261369a733f2" \
      "maia-1400 d5353ea6766356dad2d28920c6692f37a5f30963767f1a3105d33b4d0af011e8" \
      "maia-1500 35ab6f20421d59e1df3b17c5a5016947af4c6761368ef84044a9a9c7619a9a00" \
      "maia-1600 d2c9e5948581acf4b9fc0b1e720c5dc0fe64ce80cfc4a239d3f8a42e1176c876" \
      "maia-1700 d277eacd792d340a30abb464dc65127254e65cac57abca17facc469889b96478" \
      "maia-1800 0031ad7c4256b1fd09fbebd28418d644d68b26cd2a45df4967ccf5c7ec9c4965" \
      "maia-1900 e2f565f42d7cd9f122557e6dc4eb84e5bbaedceda1d404dc485d3611c7c97a12" ; do \
      set -- $e; \
      curl -fsSL --retry 3 -o "$1.pb.gz" "https://github.com/CSSLab/maia-chess/releases/download/v1.0/$1.pb.gz"; \
      echo "$2  $1.pb.gz" | sha256sum -c -; \
    done; \
    printf '%s\n' \
      "lc0 ${LC0_TAG} (Commit ${LC0_COMMIT}), GPL-3.0: https://github.com/LeelaChessZero/lc0" \
      "Maia-Gewichte v1.0 (maia-1100 … maia-1900), GPL-3.0: https://github.com/CSSLab/maia-chess" \
      "Quelltext beider Projekte unter den Adressen oben; Lizenztext: LIZENZ-GPL3.txt" > QUELLEN.txt

# ---- Rechenraum ---------------------------------------------------------------------------------------------------
FROM debian:bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      texlive-latex-base texlive-latex-recommended texlive-latex-extra texlive-pictures \
      texlive-fonts-recommended texlive-science lmodern cm-super \
      python3 python3-numpy python3-sympy python3-scipy python3-matplotlib \
      poppler-utils ca-certificates \
      python3-pil python3-xlrd python3-olefile catdoc librsvg2-bin libheif-examples ffmpeg \
      python3-docx python3-openpyxl python3-xlsxwriter python3-lxml python3-odf \
      tesseract-ocr tesseract-ocr-deu tesseract-ocr-eng \
      graphviz ghostscript python3-pandas python3-yaml \
      python3-pip libopenblas0-pthread \
    && rm -rf /var/lib/apt/lists/* /usr/share/doc/* /usr/share/man/*
COPY --from=whisper /whisper-cli /usr/local/bin/whisper-cli
COPY --from=whisper /ggml-base-q5_1.bin /opt/whisper/ggml-base-q5_1.bin
COPY --from=whisper /pptx/pptx /usr/local/lib/python3.11/dist-packages/pptx
COPY --from=whisper /dorfwerk/ /usr/local/lib/python3.11/dist-packages/
COPY --from=whisper /ort/onnxruntime /usr/local/lib/python3.11/dist-packages/onnxruntime
COPY --from=whisper /bild /opt/bild
COPY --from=whisper /handschrift /opt/handschrift
COPY --from=whisper /sherpa/ /usr/local/lib/python3.11/dist-packages/
COPY --from=whisper /parakeet /opt/parakeet
COPY --from=maiabau /opt/maia /opt/maia
RUN useradd -u 1000 -m rechner && mkdir -p /arbeit && chown rechner:rechner /arbeit
COPY apps/rechenraum/runner.py /app/runner.py
COPY apps/rechenraum/dorfwerk.py /app/dorfwerk.py
COPY apps/rechenraum/handschrift.py /app/handschrift.py
COPY apps/rechenraum/handformel.py /app/handformel.py
COPY apps/rechenraum/handbewegung.py /app/handbewegung.py
COPY apps/rechenraum/sprache.py /app/sprache.py
COPY apps/rechenraum/hershey/glyphen.json /app/hershey/glyphen.json
ENV ARBEIT_DIR=/arbeit PORT=4100 PYTHONUNBUFFERED=1 WHISPER_MODELL=/opt/whisper/ggml-base-q5_1.bin
USER rechner
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD python3 -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:4100/gesundheit',timeout=3).status==200 else 1)"
CMD ["python3", "/app/runner.py"]
