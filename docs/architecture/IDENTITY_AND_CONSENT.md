# Identity and Consent

## Identity ownership

City Care issues its own local Patient IDs such as `CCA-1025`. Koshi Valley issues its own IDs such as `KVM-2089`. The central platform issues Swasthya IDs such as `SWASTHYA-0001`.

Local hospital registration does not create a central identity or an identity mapping. A patient without a Swasthya ID can register, receive treatment, and use local records at either hospital. Existing local identifiers remain stable when a mapping is later verified.

## Explicit linking

1. A linking request identifies the hospital, its local Patient ID and the intended central identity.
2. The central owner conducts the agreed verification workflow and records the decision.
3. Only a confirmed decision establishes a mapping. Pending, rejected and conflicting requests do not link records.
4. The central platform records mapping history and returns the outcome to the relevant application.

Names, dates of birth and phone numbers alone must never automatically merge or link patients. The verification procedure and conflict-resolution ownership remain to be agreed. A locally recorded Swasthya ID is not proof of a verified mapping.

## Consent lifecycle

Consent belongs to the central platform. Hospital-local care does not require cross-hospital sharing consent.

| State | Meaning |
|---|---|
| Pending | The patient has not decided |
| Approved | Permission covers the recorded requester, source, categories, purpose and validity period |
| Rejected | The patient declined the request |
| Expired | The validity period ended |
| Revoked | Previously approved permission was withdrawn |

The patient can approve, reject or revoke through the central portal. Keep decisions and their timestamps in the central history. Expiry and revocation affect subsequent retrieval; they cannot undo information already viewed.

## Cross-hospital retrieval

1. A requester selects a central Swasthya ID, source hospital and record categories for a stated purpose.
2. The central platform identifies the source using its verified mapping and associates the request with a consent reference.
3. For an approved request, the central platform coordinates with the originating hospital using the service-to-service boundary.
4. The originating hospital independently confirms that the release is authorized and that current consent covers the patient, requester, source, categories and purpose. A missing, expired, revoked or inconclusive decision produces no release.
5. The hospital returns only the permitted local resources with source identifiers and timestamps. The central platform records the exchange outcome.

The service authentication protocol and detailed authorization design are pending specialist review. Service identity does not itself grant access to patient records. Do not use hardcoded production credentials or unrestricted API access.

## Documents and outages

Document content remains at the originating hospital. Central references identify the source hospital and document ID. Document retrieval follows the same current consent decision as other shared records. If the central decision cannot be confirmed, cross-hospital retrieval remains unavailable while local hospital workflows continue.
