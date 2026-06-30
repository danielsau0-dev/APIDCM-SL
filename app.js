process.chdir(__dirname);
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const dcmjsDimse = require('dcmjs-dimse');

const app = express();

const PORT = parseInt(process.env.PORT, 10) || 3999;
const PACS_HOST = process.env.PACS_HOST || '192.9.200.50';
const PACS_PORT = parseInt(process.env.PACS_PORT, 10) || 2104;
const PACS_AE_LOCAL = process.env.PACS_AE_LOCAL || 'SCU';
const PACS_AE_REMOTE = process.env.PACS_AE_REMOTE || 'mnmxsrvFIR';

const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:5173', 'http://192.9.200.20:5173'];

app.use(cors({ origin: corsOrigins, optionsSuccessStatus: 200 }));
app.use(express.json());

app.get('/getInformationEstudio/', (req, res) => {
  let { StudyDate, modality } = req.query;

  if (modality && modality.includes('/')) {
    modality = modality.split('/').map(m => m.trim()).join('\\');
  }

  console.log('Parametros de busqueda:', StudyDate, modality);

  const { Client } = dcmjsDimse;
  const { CFindRequest } = dcmjsDimse.requests;
  const { Status } = dcmjsDimse.constants;

  const client = new Client();

  const request = CFindRequest.createStudyFindRequest({
    StudyDate: StudyDate,
    ModalitiesInStudy: modality,
    PatientName: '',
    AccessionNumber: '',
    StudyDescription: '',
    StudyInstanceUID: ''
  });

  let studies = [];

  request.on('response', (response) => {
    if (response.getStatus() === Status.Pending && response.hasDataset()) {
      studies.push({
        patientName: response.dataset.elements.PatientName,
        accessionNumber: response.dataset.elements.AccessionNumber,
        studyDate: response.dataset.elements.StudyDate,
        studyDescription: response.dataset.elements.StudyDescription,
        studyInstanceUid: response.dataset.elements.StudyInstanceUID,
        modality: response.dataset.elements.ModalitiesInStudy
      });
    } else if (response.getStatus() === Status.Success) {
      res.json({ status: 'success', data: studies });
    }
  });

  client.addRequest(request);

  client.on('networkError', (e) => {
    console.log('Network error: ', e);
    res.status(500).json({ status: 'error', message: 'Network error occurred', error: e.message });
  });

  client.send(PACS_HOST, PACS_PORT, PACS_AE_LOCAL, PACS_AE_REMOTE);
});

app.get('/getSeriesByStudy', (req, res) => {
  const { studyUID } = req.query;

  if (!studyUID) {
    return res.status(400).json({ error: 'studyUID requerido' });
  }

  console.log('Buscar series StudyUID:', studyUID);

  const { Client } = dcmjsDimse;
  const { CFindRequest } = dcmjsDimse.requests;
  const { Status } = dcmjsDimse.constants;

  const client = new Client();

  const request = CFindRequest.createSeriesFindRequest({
    StudyInstanceUID: studyUID,
    SeriesInstanceUID: '',
    SeriesDescription: '',
    SeriesNumber: '',
    Modality: '',
    SeriesTime: '',
    ProtocolName: '',
    NumberOfSeriesRelatedInstances: '',
    BodyPartExamined: ''
  });

  const series = [];

  request.on('response', (response) => {
    if (response.getStatus() === Status.Pending && response.hasDataset()) {
      const ds = response.dataset.elements;
      series.push({
        seriesUID: ds.SeriesInstanceUID,
        description: ds.SeriesDescription,
        number: ds.SeriesNumber,
        modality: ds.Modality,
        time: ds.SeriesTime,
        protocol: ds.ProtocolName,
        bodyPart: ds.BodyPartExamined,
        images: ds.NumberOfSeriesRelatedInstances
      });
    }

    if (response.getStatus() === Status.Success) {
      console.log('Consulta finalizada');
      res.json({ status: 'success', data: series });
    }
  });

  client.addRequest(request);

  client.on('networkError', (e) => {
    console.log('Network error:', e);
    res.status(500).json({ status: 'error', message: 'Error conectando PACS', error: e.message });
  });

  client.send(PACS_HOST, PACS_PORT, PACS_AE_LOCAL, PACS_AE_REMOTE);
});

app.get('/findMatchByAccession', (req, res) => {
  const { accessionNumber, StudyDate, modality } = req.query;

  if (!accessionNumber) {
    return res.status(400).json({ error: 'accessionNumber requerido' });
  }

  console.log('=== BUSCAR ESTUDIO POR ACCESSION (DICOM) ===');
  console.log('accessionNumber:', accessionNumber);
  console.log('StudyDate:', StudyDate);
  console.log('modality:', modality);

  const { Client } = dcmjsDimse;
  const { CFindRequest } = dcmjsDimse.requests;
  const { Status } = dcmjsDimse.constants;

  const client = new Client();

  const findParams = { AccessionNumber: accessionNumber };
  if (StudyDate) findParams.StudyDate = StudyDate;
  if (modality) {
    findParams.ModalitiesInStudy = modality.includes('/')
      ? modality.split('/').map(m => m.trim()).join('\\')
      : modality;
  }

  console.log('findParams:', findParams);

  const request = CFindRequest.createStudyFindRequest(findParams);

  let studies = [];

  client.addRequest(request);

  request.on('response', (response) => {
    if (response.getStatus() === Status.Pending && response.hasDataset()) {
      studies.push({
        patientName: response.dataset.elements.PatientName,
        accessionNumber: response.dataset.elements.AccessionNumber,
        studyDate: response.dataset.elements.StudyDate,
        studyDescription: response.dataset.elements.StudyDescription,
        studyInstanceUid: response.dataset.elements.StudyInstanceUID,
        modality: response.dataset.elements.ModalitiesInStudy
      });
      console.log('Estudio encontrado DICOM:', studies[studies.length - 1]);
    } else if (response.getStatus() === Status.Success) {
      console.log('Busqueda completada. Estudios encontrados:', studies.length);
      res.json({ status: 'success', data: studies });
    }
  });

  client.on('networkError', (e) => {
    console.log('Network error: ', e);
    res.status(500).json({ status: 'error', error: e.message });
  });

  client.send(PACS_HOST, PACS_PORT, PACS_AE_LOCAL, PACS_AE_REMOTE);
});

app.listen(PORT, () => {
  console.log(`APIDCM-SL corriendo en puerto ${PORT}`);
});
