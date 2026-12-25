import { normalizeLocale } from '../utils/i18n.js';

export const BACKEND_MESSAGES = {
  en: {
    sourceLabels: {
      swasthya_id: 'Swasthya ID Health Wallet',
      'hospital-a': 'Dhading Valley General Hospital',
      'hospital-b': 'Kathmandu Metro Care Hospital',
    },
    emergencyCategories: {
      BLOOD_GROUP: 'Blood Group',
      ALLERGIES: 'Known Allergies',
      CURRENT_MEDICATIONS: 'Current Medications',
      PREVIOUS_MAJOR_SURGERIES: 'Previous Major Surgeries',
      CRITICAL_MEDICAL_CONDITIONS: 'Critical Medical Conditions',
    },
    emergencyReasons: {
      UNCONSCIOUS_PATIENT: 'Unconscious or unresponsive patient',
      LIFE_THREATENING_EMERGENCY: 'Life-threatening medical emergency',
      ACUTE_TRAUMA: 'Acute trauma or major injury',
      CARDIAC_OR_RESPIRATORY_ARREST: 'Cardiac or respiratory arrest',
      SEVERE_ALLERGIC_REACTION: 'Severe allergic reaction / anaphylaxis',
      IMMEDIATE_SURGICAL_INTERVENTION: 'Immediate surgical intervention',
      OTHER_CRITICAL_EMERGENCY: 'Other critical emergency (specify below)',
    },
    emergencyProfile: {
      notRecorded: 'Not recorded',
      notAvailableOffline: 'Not available (mapped hospital offline)',
      bloodGroupConflict: (details) =>
        `Conflicting blood group records detected across sources (${details}). Do NOT assume the newest record is clinically correct — confirm before transfusion.`,
      allergyCriticalConflict:
        'Conflicting allergy status: one source reports "None known" while another reports an active allergy. Treat allergies cautiously and verify clinically.',
      allergyDiffConflict:
        'Different allergy records exist across sources. Review every listed item and its verification status.',
      medDosageConflict:
        'Conflicting dosage or frequency records detected for the same medication across hospitals. Reconcile before administering.',
      surgeryDateConflict:
        'Conflicting dates recorded across hospitals for the same surgical procedure.',
      conditionStateConflict:
        'Conflicting severity or clinical status recorded across hospitals for the same critical condition.',
      hospitalUnavailableWarning: (hospitalName) =>
        `${hospitalName} is unavailable. Do NOT assume this hospital has no records; existing records may be missing from this view.`,
      policyNotice:
        'Emergency Access is completely separate from normal record-sharing consent. When Disabled, NO doctor, emergency contact, or administrator can override it through the emergency-access workflow.',
      lookupNotice:
        'Identity confirmed only. No medical data or emergency preference status is shown until an emergency justification is submitted and authorized by Swasthya ID.',
    },
    providerLookupNotice:
      'Patient lookup does NOT grant access to medical records. Submit an access request and wait for patient OTP verification and consent approval.',
    linkVerifiedNotice:
      'Hospital identity link verified. Separate consent is still required before any doctor can retrieve your records.',
    sharing: {
      qrClaimedMessage:
        'QR verified and linked to your provider account. Waiting for patient OTP verification and explicit approval.',
      providerRequestMessage:
        'Access request submitted. An OTP has been sent to the patient. Access stays blocked until OTP verification and explicit approval.',
      otpVerifiedMessage: 'OTP verified. Please explicitly approve or reject this sharing request.',
    },
    notifications: {
      qrClaimedTitle: 'Your QR code was scanned',
      qrClaimedMessage: (providerName, hospitalName) =>
        `${providerName} (${hospitalName}) scanned your sharing QR. Enter the OTP and approve or reject to proceed.`,
      accessRequestTitle: 'New record access request',
      accessRequestMessage: (providerName, hospitalName, count, purpose) =>
        `${providerName} (${hospitalName}) requested access to ${count} record category(ies) for: ${purpose}`,
      consentApprovedTitle: 'Patient approved record access',
      consentApprovedMessage: (swasthyaId, expiresIso) =>
        `${swasthyaId} approved scoped access until ${expiresIso}.`,
      consentRejectedTitle: 'Record access request rejected',
      consentRejectedMessage: (swasthyaId) =>
        `Patient ${swasthyaId} declined the sharing request.`,
      consentRevokedTitle: 'Record access revoked',
      consentRevokedMessage: (swasthyaId) =>
        `Patient ${swasthyaId} revoked access for this session.`,
      linkRequestTitle: (hospitalName) => `Confirm hospital linking: ${hospitalName}`,
      linkRequestMessage: (staffName, externalPatientId, swasthyaId) =>
        `${staffName} requested to link local record ${externalPatientId} to your Swasthya ID (${swasthyaId}). Open Connected Hospitals to verify (simulated OTP) or reject. Linking does NOT grant record-sharing consent.`,
      linkVerifiedTitle: (hospitalName) => `Linked to ${hospitalName}`,
      linkVerifiedMessage: (externalPatientId, swasthyaId) =>
        `Local ID ${externalPatientId} is now verified on your Swasthya ID (${swasthyaId}). Note: identity linking does NOT automatically grant cross-hospital record-sharing consent.`,
      linkRejectedTitle: (hospitalName) => `Linking request rejected: ${hospitalName}`,
      linkRejectedMessage: (externalPatientId) =>
        `You declined linking local record ${externalPatientId}. The hospital's local record remains unaffected and unlinked.`,
      emergencyPatientTitle: (hospitalName) => `Emergency access granted (${hospitalName})`,
      emergencyPatientMsg: (hospitalName, formattedTime) =>
        `Emergency access to your predefined Swasthya ID emergency profile was granted to ${hospitalName} at ${formattedTime} (expires after 30 minutes). Sign in to Swasthya ID and open Emergency Access / Access History to review this access event.`,
      emergencyContactMsg: (hospitalName, formattedTime) =>
        `Swasthya ID Alert: Emergency access to a linked patient's limited emergency profile was granted to ${hospitalName} at ${formattedTime}. No medical details are included in this message. The patient can sign in to Swasthya ID (Access History) to review this event.`,
      skippedNoContact: 'No optional emergency contact phone configured.',
      skippedNoPermission: 'Emergency contact notification skipped: patient permission disabled.',
    },
    errors: {
      NOT_FOUND: 'API endpoint not found.',
      VALIDATION_ERROR: 'Request validation failed.',
      CONFLICT: 'A record with the provided identifier already exists.',
      INVALID_IDENTIFIER: 'Invalid identifier format.',
      INTERNAL_ERROR: 'An unexpected server error occurred.',
      UNAUTHORIZED: 'Authentication is required.',
      SESSION_INVALID: 'Your session has expired. Please sign in again.',
      ACCOUNT_INACTIVE: 'This account is inactive.',
      FORBIDDEN: 'You do not have permission to access this resource.',
      EMAIL_EXISTS: 'An account with this email already exists.',
      INVALID_CREDENTIALS: 'Invalid email or password.',
      INVALID_SWASTHYA_ID: 'Enter a valid Swasthya ID (for example: SW-10001).',
      INVALID_REASON: 'Select a valid emergency reason.',
      MISSING_JUSTIFICATION: 'Provide a legitimate emergency justification (10–500 characters).',
      PATIENT_NOT_FOUND: 'No matching Swasthya ID record could be found.',
      EMERGENCY_ACCESS_DISABLED:
        'Emergency access denied. This patient has disabled Emergency Access in Swasthya ID. No doctor, contact, or administrative override is permitted.',
      DOCTOR_NOT_AUTHORIZED: 'This doctor account is not authorized to use emergency access.',
      ROLE_NOT_ALLOWED: 'Your role is not authorized to perform this action.',
      HOSPITAL_INACTIVE: 'The requesting hospital is not active in the trusted registry.',
      SESSION_NOT_FOUND: 'Session not found.',
      SESSION_OWNER_MISMATCH: 'Emergency sessions are strictly individual. Authenticate and submit your own emergency request.',
      SESSION_REVOKED: 'This emergency access session has been revoked.',
      SESSION_EXPIRED: 'This 30-minute emergency access session has expired. Start a new authenticated emergency request to continue.',
      CONTACT_NAME_REQUIRED: 'Enter the emergency contact name.',
      INVALID_CONTACT_NAME: 'Emergency contact name must be between 2 and 120 characters.',
      INVALID_RELATIONSHIP: 'Relationship must be 60 characters or fewer.',
      CONTACT_PHONE_REQUIRED: 'Enter a phone number for the emergency contact.',
      INVALID_PHONE: 'Enter a valid phone number (7 to 15 digits).',
      CONSENT_REVOKED: 'Patient has revoked access for this sharing session.',
      CONSENT_REJECTED: 'Patient rejected this sharing request.',
      CONSENT_REQUIRED: 'Explicit patient OTP verification and consent approval are required before accessing records.',
      OTP_REQUIRED: 'OTP verification has not been completed for this session.',
      ACCESS_EXPIRED: 'The approved access window for this sharing session has expired.',
      INVALID_DATE_RANGE: 'Start date must be on or before end date.',
      INVALID_QR_TOKEN: 'The scanned QR token is invalid.',
      QR_NOT_FOUND: 'This QR code is invalid or no longer exists.',
      QR_EXPIRED: 'This QR code has expired. Ask the patient to generate a new QR code.',
      QR_ALREADY_USED: 'This QR code has already been scanned or cancelled.',
      OTP_EXPIRED: 'This OTP has expired. Please request a new one.',
      OTP_MAX_ATTEMPTS: 'Maximum OTP attempts exceeded. Please request a new OTP.',
      OTP_MISSING: 'No active OTP found for this session. Request a new OTP.',
      OTP_INVALID: (p) =>
        p?.remaining !== undefined ? `Incorrect OTP. ${p.remaining} attempt(s) remaining.` : 'Incorrect OTP.',
      OTP_COOLDOWN: (p) =>
        p?.waitSeconds !== undefined
          ? `Please wait ${p.waitSeconds} seconds before requesting a new OTP.`
          : 'Please wait before requesting a new OTP.',
      OTP_VERIFICATION_REQUIRED: 'Complete OTP verification before approving record access.',
      PROVIDER_NOT_BOUND: 'No provider has claimed this sharing session yet.',
      INVALID_SCOPE: 'Approved scope cannot exceed the requested session scope.',
      ALREADY_CLOSED: 'This sharing session is already closed.',
      INVALID_HOSPITAL: 'Unsupported hospital source.',
      NO_MAPPING: 'No verified hospital mapping for this patient.',
      NOT_LINKED: 'You do not have a verified link to this hospital.',
      RECORD_NOT_FOUND: 'Record not found in your permitted health records.',
      INVALID_DATE: 'Invalid effective date.',
      LINK_REQUEST_NOT_FOUND: 'Linking request not found.',
      EXTERNAL_ID_ALREADY_LINKED: 'That local hospital record is already linked to another Swasthya ID.',
      SOURCE_OUT_OF_SCOPE: 'Requested source is not included in patient consent.',
      CATEGORY_OUT_OF_SCOPE: 'Requested category is not included in patient consent.',
      INTEGRATION_KEY_NOT_CONFIGURED: 'Hospital integration key is not configured on central platform.',
      LINK_KEY_NOT_CONFIGURED: 'Hospital linking API key is not configured on central platform.',
      SWASTHYA_ID_NOT_FOUND: 'Swasthya ID was not found.',
      MAPPING_CONFLICT: 'This Swasthya ID is already linked to a different local patient at this hospital.',
      INVALID_STATE: 'This action is not valid in the current session state.',
      UNAUTHENTICATED: 'Authenticated doctor identity is required for emergency access.',
      HOSPITAL_NOT_FOUND: 'Hospital is not configured.',
      AUTH_NOT_CONFIGURED: 'Server-to-server hospital API key is not configured.',
      INVALID_DOCUMENT_ID: 'Invalid document identifier.',
      DOCUMENT_NOT_FOUND: 'Document was not found at this hospital for this patient.',
      UPSTREAM_ERROR: 'Hospital could not serve this document.',
      UNSUPPORTED_CONTENT_TYPE: 'Hospital returned an unsupported document content type.',
      DOCUMENT_TOO_LARGE: 'Document exceeds central proxy streaming size limit.',
      STREAM_ERROR: 'Document stream was interrupted.',
      HOSPITAL_UNAVAILABLE: 'Hospital is currently unavailable. Please retry when the hospital comes back online.',
      RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
    },
    fhir: {
      notConfigured: (code) => `No FHIR adapter endpoint is configured for ${code}.`,
      authNotConfigured: (name) => `Server-to-server API key for ${name} is not configured.`,
      noLocalPatient: 'No matching local patient record found at this hospital.',
      httpError: (name, status) => `${name} FHIR adapter returned HTTP ${status}.`,
      timeout: (name, ms) => `${name} FHIR adapter timed out after ${ms} ms.`,
      unreachable: (name) => `${name} FHIR adapter is currently unreachable.`,
      emgHttpError: (name, status) =>
        `${name} is currently unavailable (HTTP ${status}). Existing records at this hospital could not be checked.`,
      emgTimeout: (name, ms) =>
        `${name} timed out after ${ms} ms. Absence of data here does NOT mean no records exist.`,
      emgUnreachable: (name) =>
        `${name} is offline or unreachable. Absence of data here does NOT mean no records exist.`,
      healthNotConfigured: 'Hospital endpoint not configured.',
      healthHttpError: (name, status) => `${name} returned HTTP ${status}.`,
      healthTimeout: (name) => `${name} health check timed out.`,
      healthUnreachable: (name) => `${name} is currently offline or unreachable.`,
      docNotFound: (docId, name) => `Document ${docId} was not found at ${name} for this patient.`,
      docUpstreamError: (name, status) => `${name} could not serve this document (HTTP ${status}).`,
      docTimeout: (name) => `${name} timed out while retrieving the document.`,
      docUnavailable: (name) => `${name} is currently unavailable. Please retry when the hospital comes back online.`,
    },
    platformVaultCity: 'Platform Vault',
    maskedPatientName: (swasthyaId) => `Swasthya Patient (${swasthyaId})`,
  },
  ne: {
    sourceLabels: {
      swasthya_id: 'स्वास्थ्य आईडी स्वास्थ्य वालेट',
      'hospital-a': 'धादिङ भ्याली जनरल अस्पताल',
      'hospital-b': 'काठमाडौं मेट्रो केयर अस्पताल',
    },
    emergencyCategories: {
      BLOOD_GROUP: 'रक्त समूह',
      ALLERGIES: 'ज्ञात एलर्जीहरू',
      CURRENT_MEDICATIONS: 'हाल खाइरहेका औषधिहरू',
      PREVIOUS_MAJOR_SURGERIES: 'अघिल्ला प्रमुख शल्यक्रियाहरू',
      CRITICAL_MEDICAL_CONDITIONS: 'गम्भीर स्वास्थ्य अवस्थाहरू',
    },
    emergencyReasons: {
      UNCONSCIOUS_PATIENT: 'बेहोस वा प्रतिक्रिया नदिने बिरामी',
      LIFE_THREATENING_EMERGENCY: 'ज्यानु-जोखिमयुक्त चिकित्सा आपतकालीन अवस्था',
      ACUTE_TRAUMA: 'गम्भीर चोटपटक वा आकस्मिक आघात',
      CARDIAC_OR_RESPIRATORY_ARREST: 'मुटु वा श्वासप्रश्वास बन्द भएको अवस्था',
      SEVERE_ALLERGIC_REACTION: 'गम्भीर एलर्जी प्रतिक्रिया / एनाफिलाक्सिस',
      IMMEDIATE_SURGICAL_INTERVENTION: 'तत्काल शल्यक्रिया आवश्यक अवस्था',
      OTHER_CRITICAL_EMERGENCY: 'अन्य गम्भीर आपतकालीन अवस्था (तल उल्लेख गर्नुहोस्)',
    },
    emergencyProfile: {
      notRecorded: 'दर्ता गरिएको छैन',
      notAvailableOffline: 'उपलब्ध छैन (सम्बद्ध अस्पताल अफलाइन छ)',
      bloodGroupConflict: (details) =>
        `स्रोतहरूबीच फरक-फरक रक्त समूह अभिलेख फेला पर्यो (${details})। सबैभन्दा नयाँ अभिलेखलाई मात्र स्वतः सही नमान्नुहोस् — रगत चढाउनु अघि चिकित्सकीय रूपमा पुष्टि गर्नुहोस्।`,
      allergyCriticalConflict:
        'एलर्जी स्थितिमा विरोधाभास: एक स्रोतले "कुनै ज्ञात एलर्जी छैन" र अर्को स्रोतले सक्रिय एलर्जी देखाएको छ। अत्यन्त सावधानी अपनाई चिकित्सकीय रूपमा प्रमाणित गर्नुहोस्।',
      allergyDiffConflict:
        'स्रोतहरूबीच फरक एलर्जी अभिलेखहरू छन्। सूचीबद्ध प्रत्येक विवरण र प्रमाणीकरण स्थिति जाँच गर्नुहोस्।',
      medDosageConflict:
        'एउटै औषधिका लागि अस्पतालहरूबीच फरक मात्रा वा सेवन आवृत्ति फेला पर्यो। दिनु अघि मिलाएर पुष्टि गर्नुहोस्।',
      surgeryDateConflict:
        'एउटै शल्यक्रियाका लागि अस्पतालहरूबीच फरक मिति अभिलेख गरिएको छ।',
      conditionStateConflict:
        'एउटै गम्भीर अवस्थाका लागि अस्पतालहरूबीच फरक गम्भीरता वा चिकित्सकीय स्थिति अभिलेख गरिएको छ।',
      hospitalUnavailableWarning: (hospitalName) =>
        `${hospitalName} हाल उपलब्ध छैन। यस अस्पतालमा अभिलेख छैन भनी नमान्नुहोस्; विद्यमान अभिलेखहरू यस दृश्यमा नदेखिएका हुन सक्छन्।`,
      policyNotice:
        'आपतकालीन पहुँच सामान्य स्वास्थ्य अभिलेख साझेदारी सहमतिभन्दा पूर्ण रूपमा अलग छ। बन्द गरिएको अवस्थामा कुनै पनि चिकित्सक, आपतकालीन सम्पर्क, वा प्रशासकले यसलाई ओभरराइड गर्न सक्दैनन्।',
      lookupNotice:
        'पहिचान मात्र पुष्टि भयो। स्वास्थ्य आईडीद्वारा आपतकालीन कारण पेश गरी स्वीकृत नभएसम्म कुनै पनि स्वास्थ्य डेटा वा आपतकालीन प्राथमिकता स्थिति देखाइँदैन।',
    },
    providerLookupNotice:
      'बिरामी खोजीले स्वास्थ्य अभिलेखमा पहुँच दिँदैन। पहुँच अनुरोध पेश गर्नुहोस् र बिरामीको OTP प्रमाणीकरण तथा स्पष्ट सहमतिको प्रतीक्षा गर्नुहोस्।',
    linkVerifiedNotice:
      'अस्पताल पहिचान लिङ्क प्रमाणित भयो। कुनै पनि चिकित्सकले अभिलेख हेर्नका लागि अझै पनि छुट्टै सहमति आवश्यक पर्छ।',
    sharing: {
      qrClaimedMessage:
        'QR प्रमाणित भई तपाईंको प्रदायक खातासँग जोडियो। बिरामीको OTP प्रमाणीकरण र स्पष्ट स्वीकृतिको प्रतीक्षा गरिँदैछ।',
      providerRequestMessage:
        'पहुँच अनुरोध पेश गरियो। बिरामीलाई OTP पठाइएको छ। OTP प्रमाणीकरण र स्पष्ट स्वीकृति नभएसम्म पहुँच बन्द रहन्छ।',
      otpVerifiedMessage: 'OTP प्रमाणित भयो। कृपया यो साझेदारी अनुरोधलाई स्पष्ट रूपमा स्वीकृत वा अस्वीकृत गर्नुहोस्।',
    },
    notifications: {
      qrClaimedTitle: 'तपाईंको QR कोड स्क्यान गरियो',
      qrClaimedMessage: (providerName, hospitalName) =>
        `${providerName} (${hospitalName}) ले तपाईंको साझेदारी QR स्क्यान गर्नुभयो। अगाडि बढ्न OTP प्रविष्ट गरी स्वीकृत वा अस्वीकृत गर्नुहोस्।`,
      accessRequestTitle: 'नयाँ स्वास्थ्य अभिलेख पहुँच अनुरोध',
      accessRequestMessage: (providerName, hospitalName, count, purpose) =>
        `${providerName} (${hospitalName}) ले ${count} अभिलेख श्रेणी(हरू) मा पहुँच अनुरोध गर्नुभएको छ। उद्देश्य: ${purpose}`,
      consentApprovedTitle: 'बिरामीले अभिलेख पहुँच स्वीकृत गर्नुभयो',
      consentApprovedMessage: (swasthyaId, expiresIso) =>
        `${swasthyaId} ले ${expiresIso} सम्मका लागि सीमित पहुँच स्वीकृत गर्नुभएको छ।`,
      consentRejectedTitle: 'अभिलेख पहुँच अनुरोध अस्वीकृत गरियो',
      consentRejectedMessage: (swasthyaId) =>
        `बिरामी ${swasthyaId} ले साझेदारी अनुरोध अस्वीकार गर्नुभयो।`,
      consentRevokedTitle: 'अभिलेख पहुँच फिर्ता लिइयो',
      consentRevokedMessage: (swasthyaId) =>
        `बिरामी ${swasthyaId} ले यस सत्रको पहुँच फिर्ता लिनुभएको छ।`,
      linkRequestTitle: (hospitalName) => `अस्पताल लिङ्क पुष्टि गर्नुहोस्: ${hospitalName}`,
      linkRequestMessage: (staffName, externalPatientId, swasthyaId) =>
        `${staffName} ले स्थानीय अभिलेख ${externalPatientId} लाई तपाईंको स्वास्थ्य आईडी (${swasthyaId}) सँग जोड्न अनुरोध गर्नुभएको छ। प्रमाणित (सिमुलेटेड OTP) वा अस्वीकृत गर्न जोडिएका अस्पतालहरू खोल्नुहोस्। पहिचान लिङ्कले अभिलेख साझेदारी सहमति दिँदैन।`,
      linkVerifiedTitle: (hospitalName) => `${hospitalName} सँग जोडियो`,
      linkVerifiedMessage: (externalPatientId, swasthyaId) =>
        `स्थानीय आईडी ${externalPatientId} अब तपाईंको स्वास्थ्य आईडी (${swasthyaId}) मा प्रमाणित भएको छ। नोट: पहिचान लिङ्कले स्वतः अन्तर-अस्पताल अभिलेख साझेदारी सहमति प्रदान गर्दैन।`,
      linkRejectedTitle: (hospitalName) => `लिङ्क अनुरोध अस्वीकृत: ${hospitalName}`,
      linkRejectedMessage: (externalPatientId) =>
        `तपाईंले स्थानीय अभिलेख ${externalPatientId} जोड्ने अनुरोध अस्वीकार गर्नुभयो। अस्पतालको स्थानीय अभिलेख यथावत् र अनलिङ्क नै रहन्छ।`,
      emergencyPatientTitle: (hospitalName) => `आपतकालीन पहुँच स्वीकृत (${hospitalName})`,
      emergencyPatientMsg: (hospitalName, formattedTime) =>
        `तपाईंको पूर्व-निर्धारित स्वास्थ्य आईडी आपतकालीन प्रोफाइलमा ${hospitalName} लाई ${formattedTime} मा आपतकालीन पहुँच दिइएको छ (३० मिनेटपछि स्वतः समाप्त हुन्छ)। यो पहुँच घटना समीक्षा गर्न स्वास्थ्य आईडीमा साइन इन गरी आपतकालीन पहुँच / पहुँच इतिहास खोल्नुहोस्।`,
      emergencyContactMsg: (hospitalName, formattedTime) =>
        `स्वास्थ्य आईडी सूचना: सम्बन्धित बिरामीको सीमित आपतकालीन प्रोफाइलमा ${hospitalName} लाई ${formattedTime} मा आपतकालीन पहुँच दिइएको छ। यस सन्देशमा कुनै स्वास्थ्य विवरण समावेश छैन। बिरामीले स्वास्थ्य आईडी (पहुँच इतिहास) मा लगइन गरी समीक्षा गर्न सक्नुहुन्छ।`,
      skippedNoContact: 'कुनै वैकल्पिक आपतकालीन सम्पर्क फोन नम्बर कन्फिगर गरिएको छैन।',
      skippedNoPermission: 'आपतकालीन सम्पर्क सूचना पठाइएन: बिरामीको अनुमति बन्द छ।',
    },
    errors: {
      NOT_FOUND: 'API अन्त्यबिन्दु फेला परेन।',
      VALIDATION_ERROR: 'अनुरोध प्रमाणीकरण असफल भयो।',
      CONFLICT: 'दिइएको पहिचानकर्ता सहितको अभिलेख पहिले नै अवस्थित छ।',
      INVALID_IDENTIFIER: 'अमान्य पहिचानकर्ता ढाँचा।',
      INTERNAL_ERROR: 'अप्रत्याशित सर्भर त्रुटि भयो।',
      UNAUTHORIZED: 'प्रमाणीकरण आवश्यक छ।',
      SESSION_INVALID: 'तपाईंको सत्र समाप्त भएको छ। कृपया फेरि साइन इन गर्नुहोस्।',
      ACCOUNT_INACTIVE: 'यो खाता निष्क्रिय छ।',
      FORBIDDEN: 'तपाईंलाई यो स्रोतमा पहुँच गर्ने अनुमति छैन।',
      EMAIL_EXISTS: 'यो इमेल भएको खाता पहिले नै अवस्थित छ।',
      INVALID_CREDENTIALS: 'अमान्य इमेल वा पासवर्ड।',
      INVALID_SWASTHYA_ID: 'मान्य स्वास्थ्य आईडी प्रविष्ट गर्नुहोस् (उदाहरण: SW-10001)।',
      INVALID_REASON: 'मान्य आपतकालीन कारण चयन गर्नुहोस्।',
      MISSING_JUSTIFICATION: 'वैध आपतकालीन कारण (१०–५०० अक्षर) उल्लेख गर्नुहोस्।',
      PATIENT_NOT_FOUND: 'मिल्दो स्वास्थ्य आईडी अभिलेख फेला परेन।',
      EMERGENCY_ACCESS_DISABLED:
        'आपतकालीन पहुँच अस्वीकृत गरियो। यस बिरामीले स्वास्थ्य आईडीमा आपतकालीन पहुँच बन्द गर्नुभएको छ। चिकित्सक, सम्पर्क व्यक्ति वा प्रशासकीय ओभरराइड अनुमति छैन।',
      DOCTOR_NOT_AUTHORIZED: 'यो चिकित्सक खाता आपतकालीन पहुँच प्रयोग गर्न अधिकृत छैन।',
      ROLE_NOT_ALLOWED: 'तपाईंको भूमिका यो कार्य गर्न अधिकृत छैन।',
      HOSPITAL_INACTIVE: 'अनुरोध गर्ने अस्पताल विश्वसनीय दर्तामा सक्रिय छैन।',
      SESSION_NOT_FOUND: 'सत्र फेला परेन।',
      SESSION_OWNER_MISMATCH: 'आपतकालीन सत्रहरू पूर्ण रूपमा व्यक्तिगत हुन्छन्। प्रमाणित भई आफ्नै आपतकालीन अनुरोध पेश गर्नुहोस्।',
      SESSION_REVOKED: 'यो आपतकालीन पहुँच सत्र फिर्ता लिइएको छ।',
      SESSION_EXPIRED: 'यो ३०-मिनेटको आपतकालीन पहुँच सत्र समाप्त भएको छ। जारी राख्न नयाँ प्रमाणित आपतकालीन अनुरोध सुरु गर्नुहोस्।',
      CONTACT_NAME_REQUIRED: 'आपतकालीन सम्पर्कको नाम प्रविष्ट गर्नुहोस्।',
      INVALID_CONTACT_NAME: 'आपतकालीन सम्पर्कको नाम २ देखि १२० अक्षरको बीचमा हुनुपर्छ।',
      INVALID_RELATIONSHIP: 'सम्बन्ध ६० अक्षर वा कम हुनुपर्छ।',
      CONTACT_PHONE_REQUIRED: 'आपतकालीन सम्पर्कको फोन नम्बर प्रविष्ट गर्नुहोस्।',
      INVALID_PHONE: 'मान्य फोन नम्बर प्रविष्ट गर्नुहोस् (७ देखि १५ अंक)।',
      CONSENT_REVOKED: 'बिरामीले यस साझेदारी सत्रको पहुँच फिर्ता लिनुभएको छ।',
      CONSENT_REJECTED: 'बिरामीले यो साझेदारी अनुरोध अस्वीकार गर्नुभएको छ।',
      CONSENT_REQUIRED: 'अभिलेख पहुँच गर्नुअघि बिरामीको स्पष्ट OTP प्रमाणीकरण र सहमति स्वीकृति आवश्यक छ।',
      OTP_REQUIRED: 'यस सत्रका लागि OTP प्रमाणीकरण पूरा भएको छैन।',
      ACCESS_EXPIRED: 'यस साझेदारी सत्रको स्वीकृत पहुँच अवधि समाप्त भएको छ।',
      INVALID_DATE_RANGE: 'सुरु मिति अन्त्य मिति वा सोभन्दा अघिको हुनुपर्छ।',
      INVALID_QR_TOKEN: 'स्क्यान गरिएको QR टोकन अमान्य छ।',
      QR_NOT_FOUND: 'यो QR कोड अमान्य छ वा अब अवस्थित छैन।',
      QR_EXPIRED: 'यो QR कोडको म्याद समाप्त भएको छ। बिरामीलाई नयाँ QR कोड बनाउन भन्नुहोस्।',
      QR_ALREADY_USED: 'यो QR कोड पहिले नै स्क्यान वा रद्द भइसकेको छ।',
      OTP_EXPIRED: 'यो OTP को म्याद समाप्त भएको छ। कृपया नयाँ OTP अनुरोध गर्नुहोस्।',
      OTP_MAX_ATTEMPTS: 'अधिकतम OTP प्रयास संख्या नाघ्यो। कृपया नयाँ OTP अनुरोध गर्नुहोस्।',
      OTP_MISSING: 'यस सत्रका लागि सक्रिय OTP फेला परेन। नयाँ OTP अनुरोध गर्नुहोस्।',
      OTP_INVALID: (p) =>
        p?.remaining !== undefined ? `गलत OTP। बाँकी प्रयास: ${p.remaining}।` : 'गलत OTP।',
      OTP_COOLDOWN: (p) =>
        p?.waitSeconds !== undefined
          ? `नयाँ OTP अनुरोध गर्नुअघि कृपया ${p.waitSeconds} सेकेन्ड प्रतीक्षा गर्नुहोस्।`
          : 'नयाँ OTP अनुरोध गर्नुअघि कृपया प्रतीक्षा गर्नुहोस्।',
      OTP_VERIFICATION_REQUIRED: 'अभिलेख पहुँच स्वीकृत गर्नुअघि OTP प्रमाणीकरण पूरा गर्नुहोस्।',
      PROVIDER_NOT_BOUND: 'अहिलेसम्म कुनै पनि प्रदायकले यो साझेदारी सत्र दाबी गरेका छैनन्।',
      INVALID_SCOPE: 'स्वीकृत दायरा अनुरोध गरिएको सत्र दायराभन्दा बढी हुन सक्दैन।',
      ALREADY_CLOSED: 'यो साझेदारी सत्र पहिले नै बन्द भइसकेको छ।',
      INVALID_HOSPITAL: 'असमर्थित अस्पताल स्रोत।',
      NO_MAPPING: 'यस बिरामीका लागि प्रमाणित अस्पताल लिङ्क फेला परेन।',
      NOT_LINKED: 'तपाईंसँग यस अस्पतालको प्रमाणित लिङ्क छैन।',
      RECORD_NOT_FOUND: 'तपाईंको अनुमत स्वास्थ्य अभिलेखमा यो अभिलेख फेला परेन।',
      INVALID_DATE: 'अमान्य प्रभावकारी मिति।',
      LINK_REQUEST_NOT_FOUND: 'लिङ्क अनुरोध फेला परेन।',
      EXTERNAL_ID_ALREADY_LINKED: 'त्यो स्थानीय अस्पताल अभिलेख पहिले नै अर्को स्वास्थ्य आईडीसँग जोडिएको छ।',
      SOURCE_OUT_OF_SCOPE: 'अनुरोध गरिएको स्रोत बिरामीको सहमतिमा समावेश छैन।',
      CATEGORY_OUT_OF_SCOPE: 'अनुरोध गरिएको श्रेणी बिरामीको सहमतिमा समावेश छैन।',
      INTEGRATION_KEY_NOT_CONFIGURED: 'केन्द्रीय प्लेटफर्ममा अस्पताल एकीकरण कुञ्जी कन्फिगर गरिएको छैन।',
      LINK_KEY_NOT_CONFIGURED: 'केन्द्रीय प्लेटफर्ममा अस्पताल लिङ्किङ API कुञ्जी कन्फिगर गरिएको छैन।',
      SWASTHYA_ID_NOT_FOUND: 'स्वास्थ्य आईडी फेला परेन। स्थानीय बिरामी दर्ता यथावत् र अनलिङ्क नै छ।',
      MAPPING_CONFLICT: 'यो स्वास्थ्य आईडी पहिले नै यस अस्पतालको अर्को स्थानीय बिरामीसँग जोडिएको छ।',
      INVALID_STATE: 'हालको सत्र स्थितिमा यो कार्य मान्य छैन।',
      UNAUTHENTICATED: 'आपतकालीन पहुँचका लागि प्रमाणित चिकित्सक पहिचान आवश्यक छ।',
      HOSPITAL_NOT_FOUND: 'अस्पताल कन्फिगर गरिएको छैन।',
      AUTH_NOT_CONFIGURED: 'अस्पताल सर्भर-टु-सर्भर API कुञ्जी कन्फिगर गरिएको छैन।',
      INVALID_DOCUMENT_ID: 'अमान्य कागजात पहिचानकर्ता।',
      DOCUMENT_NOT_FOUND: 'यस बिरामीका लागि यो अस्पतालमा कागजात फेला परेन।',
      UPSTREAM_ERROR: 'अस्पतालले यो कागजात उपलब्ध गराउन सकेन।',
      UNSUPPORTED_CONTENT_TYPE: 'अस्पतालले असमर्थित कागजात सामग्री प्रकार पठायो।',
      DOCUMENT_TOO_LARGE: 'कागजात केन्द्रीय प्रोक्सी स्ट्रिमिङ आकार सीमाभन्दा ठूलो छ।',
      STREAM_ERROR: 'कागजात स्ट्रिम बीचमै अवरुद्ध भयो।',
      HOSPITAL_UNAVAILABLE: 'अस्पताल हाल उपलब्ध छैन। कृपया अस्पताल पुनः अनलाइन भएपछि प्रयास गर्नुहोस्।',
      RATE_LIMITED: 'धेरै अनुरोधहरू पठाइयो। कृपया एक क्षण पर्खेर पुन: प्रयास गर्नुहोस्।',
    },
    fhir: {
      notConfigured: (code) => `${code} का लागि कुनै FHIR एडाप्टर अन्त्यबिन्दु कन्फिगर गरिएको छैन।`,
      authNotConfigured: (name) => `${name} का लागि सर्भर-टु-सर्भर API कुञ्जी कन्फिगर गरिएको छैन।`,
      noLocalPatient: 'यस अस्पतालमा मिल्दो स्थानीय बिरामी अभिलेख फेला परेन।',
      httpError: (name, status) => `${name} FHIR एडाप्टरले HTTP ${status} फर्कायो।`,
      timeout: (name, ms) => `${name} FHIR एडाप्टर ${ms} ms पछि समय समाप्त भयो।`,
      unreachable: (name) => `${name} FHIR एडाप्टर हाल पहुँचयोग्य छैन।`,
      emgHttpError: (name, status) =>
        `${name} हाल उपलब्ध छैन (HTTP ${status})। यस अस्पतालमा रहेका अभिलेखहरू जाँच गर्न सकिएन।`,
      emgTimeout: (name, ms) =>
        `${name} ${ms} ms पछि समय समाप्त भयो। यहाँ डेटा नदेखिनुको अर्थ अभिलेख छैन भन्ने होइन।`,
      emgUnreachable: (name) =>
        `${name} अफलाइन वा पहुँचयोग्य छैन। यहाँ डेटा नदेखिनुको अर्थ अभिलेख छैन भन्ने होइन।`,
      healthNotConfigured: 'अस्पताल अन्त्यबिन्दु कन्फिगर गरिएको छैन।',
      healthHttpError: (name, status) => `${name} ले HTTP ${status} फर्कायो।`,
      healthTimeout: (name) => `${name} स्वास्थ्य जाँच समय समाप्त भयो।`,
      healthUnreachable: (name) => `${name} हाल अफलाइन वा पहुँचयोग्य छैन।`,
      docNotFound: (docId, name) => `यस बिरामीका लागि ${name} मा कागजात ${docId} फेला परेन।`,
      docUpstreamError: (name, status) => `${name} ले यो कागजात उपलब्ध गराउन सकेन (HTTP ${status})।`,
      docTimeout: (name) => `कागजात प्राप्त गर्दा ${name} को समय समाप्त भयो।`,
      docUnavailable: (name) => `${name} हाल उपलब्ध छैन। अस्पताल पुनः अनलाइन भएपछि पुन: प्रयास गर्नुहोस्।`,
    },
    platformVaultCity: 'प्लेटफर्म भल्ट',
    maskedPatientName: (swasthyaId) => `स्वास्थ्य बिरामी (${swasthyaId})`,
  },
};

export function getMessages(locale = 'en') {
  return BACKEND_MESSAGES[normalizeLocale(locale)] || BACKEND_MESSAGES.en;
}

export function translateErrorMessage(code, fallbackMessage, locale = 'en', params = undefined) {
  const norm = normalizeLocale(locale);
  if (norm === 'en' && fallbackMessage) return fallbackMessage;
  const msgSet = getMessages(norm).errors;
  const entry = msgSet[code];
  if (typeof entry === 'function') {
    return entry(params);
  }
  if (typeof entry === 'string') {
    return entry;
  }
  return fallbackMessage || msgSet.INTERNAL_ERROR;
}

const ZOD_NE_MAP = new Map([
  ['Enter the emergency contact name.', 'आपतकालीन सम्पर्कको नाम प्रविष्ट गर्नुहोस्।'],
  ['Enter a phone number for the emergency contact.', 'आपतकालीन सम्पर्कको फोन नम्बर प्रविष्ट गर्नुहोस्।'],
  ['Enter a valid Swasthya ID (for example: SW-10001).', 'मान्य स्वास्थ्य आईडी प्रविष्ट गर्नुहोस् (उदाहरण: SW-10001)।'],
  ['Enter a valid Swasthya ID (e.g., SW-10001).', 'मान्य स्वास्थ्य आईडी प्रविष्ट गर्नुहोस् (उदाहरण: SW-10001)।'],
  ['Provide a legitimate emergency justification (at least 10 characters).', 'वैध आपतकालीन कारण प्रदान गर्नुहोस् (कम्तीमा १० अक्षर)।'],
  ['Please confirm that you understand this change before saving.', 'बचत गर्नुअघि तपाईंले यो परिवर्तन बुझ्नुभएको छ भनी पुष्टि गर्नुहोस्।'],
  ['Select at least one record source.', 'कम्तीमा एक अभिलेख स्रोत चयन गर्नुहोस्।'],
  ['Select at least one record category.', 'कम्तीमा एक अभिलेख श्रेणी चयन गर्नुहोस्।'],
  ['Use YYYY-MM-DD format.', 'YYYY-MM-DD ढाँचा प्रयोग गर्नुहोस्।'],
  ['Use YYYY-MM-DD date format.', 'YYYY-MM-DD मिति ढाँचा प्रयोग गर्नुहोस्।'],
  ['Provide a clear purpose for requesting access.', 'पहुँच अनुरोध गर्नुको स्पष्ट उद्देश्य उल्लेख गर्नुहोस्।'],
  ['OTP must be a 6-digit code.', 'OTP ६-अंकको कोड हुनुपर्छ।'],
  ['Verification code must be 6 digits.', 'प्रमाणीकरण कोड ६ अंकको हुनुपर्छ।'],
]);

export function translateZodMessage(issue, locale = 'en') {
  const norm = normalizeLocale(locale);
  const raw = issue?.message || '';
  if (norm === 'en') return raw || BACKEND_MESSAGES.en.errors.VALIDATION_ERROR;
  if (ZOD_NE_MAP.has(raw)) return ZOD_NE_MAP.get(raw);
  const field = issue?.path?.[0];
  if (field === 'email') return 'मान्य इमेल ठेगाना प्रविष्ट गर्नुहोस्।';
  if (field === 'password') return 'पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ।';
  if (field === 'fullName') return 'पूरा नाम कम्तीमा २ अक्षरको हुनुपर्छ।';
  if (field === 'phone') return 'मान्य फोन नम्बर प्रविष्ट गर्नुहोस्।';
  if (field === 'language') return 'भाषा "en" वा "ne" हुनुपर्छ।';
  return BACKEND_MESSAGES.ne.errors.VALIDATION_ERROR;
}
