# APIDCM-SL

API proxy DICOM entre el frontend y el PACS (Carestream) de San Lucas.

## Origen del código

Este proyecto se creó a partir del análisis de dos proyectos existentes en `D:\node\`:

### `dcmqr-GIT` (puerto 3999)
- Versión limpia que se sube a GitHub para producción
- Se tomó como **base** por su estructura con `dotenv` y código mínimo
- Provee los endpoints: `/getInformationEstudio/`, `/getSeriesByStudy`

### `dcmqr` (puerto 3000)
- Versión completa de desarrollo con Oracle, Orthanc y utilidades experimentales
- Se tomó de él:
  - El endpoint `/findMatchByAccession` (no existía en `dcmqr-GIT`)
  - La lógica de splitting de modalidades (`CR/DX` → `CR\DX`)
  - Se corrigió para devolver **todos** los estudios (originalmente filtraba a 1)

### `dcmqr-OLD`
- Backup. No se utilizó.

## Endpoints incluidos

| Endpoint | Origen | Descripción |
|---|---|---|
| `GET /getInformationEstudio/` | `dcmqr-GIT` + fix modality split de `dcmqr` | Busca estudios por fecha y modalidad |
| `GET /getSeriesByStudy` | `dcmqr-GIT` | Obtiene series de un estudio por StudyUID |
| `GET /findMatchByAccession` | `dcmqr` (corregido) | Busca estudios por AccessionNumber. **Devuelve TODOS los resultados** (en `dcmqr` original filtraba a 1) |

## Código excluido (y por qué)

| Funcionalidad | Proyecto origen | Motivo de exclusión |
|---|---|---|
| Oracle DB (`oracledb`) | `dcmqr` | Solo necesaria para admin de PACS, no para el frontend |
| Orthanc (`axios`, `cheerio`, `tough-cookie`) | `dcmqr` | Proxy Orthanc no usado desde el frontend |
| `/verificarEstudio/` | Ambos | No es llamado desde el frontend |
| `/retrieveEstudio/` | `dcmqr` | Solo para admin (mover estudios a Orthanc) |
| `/thumbnailsEstudio/` | `dcmqr` | Solo para previsualización Orthanc |
| `/modifyStudy/` | `dcmqr` | Solo para admin PACS |
| `/assignStudyToPatient/` | `dcmqr` | Solo para admin PACS |
| `/nsetPatient/` | `dcmqr` | Solo para admin PACS |
| `/getStudiesByDate/` | `dcmqr` | Sin uso desde el frontend |
| `/getStudyByAccessionExact/` | `dcmqr` | Usa Oracle, reemplazado por `/findMatchByAccession` |
| Endpoints `/temp/` | `dcmqr` | Solo debug temporal |
| Endpoints `/oracle/` | `dcmqr` | Solo admin Oracle |
| `https` / `SSL` | `dcmqr` | No necesario en dev |
| `dicom-parser`, `dicomjs`, `dicomweb-client` | `dcmqr` | No utilizados |

## Fix aplicado: contador de estudios duplicados

En `dcmqr` (original), `/findMatchByAccession` hacía:
```javascript
const exactMatch = studies.find(s => String(s.accessionNumber) === String(accessionNumber));
if (exactMatch) res.json({ data: [exactMatch] });  // ← solo 1
else if (studies.length > 0) res.json({ data: [studies[0]] });  // ← solo 1
```

Esto causaba que el frontend siempre recibiera `total=1` aunque el PACS tuviera múltiples estudios con el mismo AccessionNumber. El fix devuelve el array completo:
```javascript
res.json({ data: studies });  // ← todos
```

## Configuración

Variables de entorno (`.env`):

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | 3999 | Puerto del servidor |
| `PACS_HOST` | 192.9.200.50 | IP del PACS Carestream |
| `PACS_PORT` | 2104 | Puerto DICOM del PACS |
| `PACS_AE_LOCAL` | SCU | AE Title local |
| `PACS_AE_REMOTE` | mnmxsrvFIR | AE Title remoto (Carestream) |
| `CORS_ORIGINS` | http://localhost:5173,... | Orígenes CORS permitidos |

## Dependencias

Solo las necesarias (4):

- `express` - Servidor web
- `cors` - Middleware CORS
- `dcmjs-dimse` ^0.1.27 - Cliente DICOM C-FIND
- `dotenv` - Configuración por entorno

## Uso

```bash
cd D:\node\APIDCM-SL
npm start
```
