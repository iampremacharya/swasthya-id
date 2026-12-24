import { useRef, useState } from 'react';
import { documentsForPatient, prepareDemoDocuments } from '../features/hospital/hospitalDemoWorkflow.js';

export function useHospitalDemoDocuments(hospitalId, patients) {
  const [documents, setDocuments] = useState([]);
  const nextId = useRef(1);
  function add(localPatientId, files) {
    const result = prepareDemoDocuments({ hospitalId, localPatientId, patients, files, nextId: nextId.current });
    nextId.current = result.nextId;
    if (result.documents.length) setDocuments((current) => [...current, ...result.documents]);
    return result.errors;
  }
  function remove(localPatientId, id) {
    setDocuments((current) => current.filter((document) =>
      !(document.hospitalId === hospitalId && document.localPatientId === localPatientId && document.id === id)));
  }
  return { add, remove, forPatient: (id) => documentsForPatient(documents, hospitalId, id) };
}
