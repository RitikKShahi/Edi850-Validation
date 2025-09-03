const { X12Parser } = require('node-x12');

// Function to generate the correctly-padded ISA segment
function getCorrectedISA() {
  const isa_01 = '00'.padEnd(2, ' ');
  const isa_02 = ''.padEnd(10, ' ');
  const isa_03 = '00'.padEnd(2, ' ');
  const isa_04 = ''.padEnd(10, ' ');
  const isa_05 = '01'.padEnd(2, ' ');
  const isa_06 = 'SENDER1'.padEnd(10, ' ');
  const isa_07 = '1B'.padEnd(2, ' ');
  const isa_08 = 'RECEIVER1'.padEnd(10, ' ');
  const isa_09 = '071216'.padEnd(6, ' ');
  const isa_10 = '1406'.padEnd(4, ' ');
  const isa_11 = 'U'.padEnd(1, ' ');
  const isa_12 = '00204'.padEnd(5, ' ');
  const isa_13 = '000000263'.padEnd(9, ' ');
  const isa_14 = '1'.padEnd(1, ' ');
  const isa_15 = 'T'.padEnd(1, ' ');
  const isa_16 = '>';

  // Construct the final ISA string, ensuring the total length is 106 characters
  return `ISA*${isa_01}*${isa_02}*${isa_03}*${isa_04}*${isa_05}*${isa_06}*${isa_07}*${isa_08}*${isa_09}*${isa_10}*${isa_11}*${isa_12}*${isa_13}*${isa_14}*${isa_15}*${isa_16}~`;
}


const runTest = () => {
  try {
    console.log("Starting parser test...");
    
    // Use the programmatically generated ISA segment
    const isaSegment = getCorrectedISA();
    
    const ediString = `${isaSegment}
GS*IN*SENDER1*RECEIVER1*20071216*1406*000000001*X*004010~
ST*850*0001~
BEG*00*SA*XX-1234**20170301**NA~
PER*BD*ED SMITH*TE*8001234567~
TAX*53247765*SP*CA*********9~
N1*BY*ABC AEROSPACE*9*1234567890101~
N2*AIRCRAFT DIVISION~
N3*2000 JET BLVD~
N4*FIGHTER TOWN*CA*98898~
PO1*1*25*EA*36*PE*MG*XYZ-1234~
MEA*WT*WT*10*OZ~
IT8*******B0~
SCH*25*EA***106*20170615~
CTT*1~
AMT*TT*900~
SE*15*0001~
GE*1*000000001~
IEA*1*000000263~
`;

    const parser = new X12Parser(true);
    const interchange = parser.parse(ediString);
    
    const firstTransactionSet = interchange?.functionalGroups?.[0]?.transactionSets?.[0];

    if (!firstTransactionSet) {
      console.error("FAIL: Could not find a valid transaction set (ST segment).");
      console.error("This means the parser failed to process the transaction set.");
    } else {
      console.log("SUCCESS: Parser found the transaction set.");
      console.log("Transaction Type:", firstTransactionSet.segments?.[0]?.elements?.[1]);
    }
  } catch (error) {
    console.error("CRITICAL FAILURE: Parser threw an exception.");
    console.error("Error:", error.message);
  }
};

runTest();