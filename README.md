# EDI 850 Purchase Order Validator
## Features

-   **Full Envelope Validation:** Verifies control numbers and counts for all three layers (ISA/IEA, GS/GE, and ST/SE).
-   **Custom Business Rule Validation:** Enforces specific business rules for the header, line item details, and summary sections.
-   **Data Sanitization:** Automatically cleans input strings to handle common formatting issues like non-standard characters and inconsistent line endings.
-   **Detailed Error Reporting:** Provides clear, specific error messages for both structural and business rule failures.
-   **API-Based:** Built as a Next.js API route for easy integration with web frontends or other services.

## Prerequisites

-   [Node.js](https://nodejs.org/) (v18.x or later recommended)
-   [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)

## Installation

1.  **Clone the repository:**
    ```bash
    git clone <your-repository-url>
    cd <your-project-directory>
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Run the development server:**
    ```bash
    npm run dev
    ```
    The application will be running on `http://localhost:3000`.

## API Usage

The validator is exposed via a single API endpoint.

-   **Endpoint:** `POST /api/validate-edi`
-   **Content-Type:** `application/json`

#### Request Body

The request body should be a JSON object containing the EDI data as a single string.

```json
{
  "ediString": "ISA*00* *00* *16*SENDER...~IEA*1*000000263~"
}


Success Response (200 OK)
If the EDI is fully valid, the API will return a success object with the parsed data.
{
  "isValid": true,
  "message": "EDI 850 file is valid and passes all business rule checks.",
  "parsedData": {
    "header": ["850", "000000010"],
    "segments": [
      { "tag": "BEG", "elements": [...] },
      { "tag": "N1", "elements": [...] }
    ]
  }
}


Code Overview
The core logic is contained within src/lib/edi/validator.ts and follows a two-phase validation pipeline for clarity and maintainability.

Phase 1: Structural Validation (validateEdi function)
This function is the main "gatekeeper." It takes the raw EDI string and is responsible for:

Sanitizing the input data.

Parsing the string using node-x12.

Performing all structural checks on the ISA/IEA, GS/GE, and ST/SE envelopes.

If successful, it converts the transaction to a clean JSON object and passes it to Phase 2.

Phase 2: Business Validation (validate850 function)
This function is the "detective." It receives a structurally-sound JSON object and performs detailed business rule checks on the content, such as:

Verifying mandatory data in the header (BEG, DTM, N1).

Looping through each line item (PO1) to check quantities, prices, and related segments (PID, PO4).

Performing cross-checks on the summary totals (CTT, AMT).

Implemented Validation Rules
The validator currently enforces the following rules:

Envelope Validation
ISA/IEA, GS/GE, and ST/SE control numbers must match.

ISA/IEA group count, GS/GE transaction count, and ST/SE segment count must be correct.

GS01 functional identifier must be PO.

ST01 transaction set identifier must be 850.

Header Business Rules
BEG segment must be present.

BEG03 (PO Number) must be present.

BEG05 (PO Date) must be present and in YYYYMMDD format.

DTM*002 (Requested Ship Date) must be present with a valid date.

N1*ST (Ship To Party) must be present.

Line Item Business Rules
At least one PO1 segment must exist.

For each PO1:

PO102 (Quantity) must be a positive number.

PO104 (Unit Price) must be a non-negative number.

PO107 (Product ID) must be present.

A corresponding PID segment must follow.

If a PO4 segment is present, PO401 (Pack) must be a positive number.

Summary Business Rules
CTT segment must be present.

CTT01 count must match the actual number of PO1 segments.

AMT*TT or AMT*1 segment must be present.

AMT02 total amount must match the calculated sum of (quantity * price) for all line items.

