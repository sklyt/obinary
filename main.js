
import { writeFileSync, fstatSync, openSync, closeSync } from "fs";
const obj = {
    age: 26,
    randNum16: 256,
    randNum16: 16000,
    randNum32: 33000,
    hello: "world",
    thisisastr: "a long string lowkey",
    // stack: ['c++', "js", "golang"],
    // hobbies: ["competitive gaming", "hacking node.js", "football"]
}


const TYPES = {
    numF: 1,
    numI8: 2,
    numI16: 3,
    numI32: 4,
    string: 5,
    array: 6,

}

const DATATOTYPES = {
    1: "numF",
    2: "numI8",
    3: "numI16",
    4: "numI32",
    5: "string",
    6: "array",

}

function getObjectKeysAndValues(obj) {
    //  Object.values() in JavaScript maintains the order of properties as defined by the ECMAScript specification.
    //Object.keys(), Object.values(), and Object.entries() in JavaScript maintain a predictable order for the properties they return. 
    const keys = Object.keys(obj);
    const values = Object.values(obj);
    return [keys, values]; // Returns an array where the first element is the keys array and the second is the values array
}




/**
 * 
 * @param {Array<string>} keys 
 */
function serKeys(keys) {
    let len = 0;
    for (let i = 0; i < keys.length; i++) {
        len += keys[i].length;
    }
    const finallen = len + keys.length + 2
    const buf = Buffer.allocUnsafe(finallen)
    buf.writeUInt16BE(finallen)
    let writer = 2;
    for (const k of keys) {
        if (k.length > 255) throw new Error(`Key too long: "${k}" (${k.length} bytes) max 255`);
        buf.writeUInt8(k.length, writer)
        writer++;
        const written = buf.write(k, writer, 'utf8');
        writer += written;
    }

    return buf;
}


function deserKeys(buf) {
    // const keysLen = buf.readUInt16BE(0)
    let reader = 2;
    let keys = []
    while (reader < buf.length) {
        const keylen = buf.readUInt8(reader)
        // console.log(keylen)
        reader++;
        const key = buf.slice(reader, reader + keylen)
        keys.push(key.toString("utf8"))
        reader += keylen;

    }
    return keys;
}



function isFloat(num) {
    return !Number.isInteger(num)
}




function seNumber(num) {
    let buf
    if (isFloat(num)) {
        buf = Buffer.allocUnsafe(5)
        buf.writeInt8(TYPES.numF, 0)
        buf.writeFloatBE(num, 1)
        return buf;

    }

    let typeofnum;
    if (num >= -128 && num <= 127) {
        typeofnum = "8";
    } else if (num >= -32768 && num <= 32767) {
        typeofnum = "16";
    } else {
        typeofnum = "32";
    }
    buf = Buffer.allocUnsafe(typeofnum == "8" ? 2 : typeofnum == "16" ? 3 : 5);

    switch (typeofnum) {
        case "8":
            buf.writeInt8(TYPES.numI8, 0)
            buf.writeInt8(num, 1)
            break;
        case "16":
            buf.writeInt8(TYPES.numI16, 0)
            buf.writeInt16BE(num, 1)
            break;
        case "32":
            buf.writeInt8(TYPES.numI32, 0)
            buf.writeInt32BE(num, 1)
            break;
        default:
            break;
    }

    return buf;


}

function seString(str) {
    const buf = Buffer.allocUnsafe(str.length + 3)
    buf.writeInt8(TYPES.string, 0)

    buf.writeInt16BE(str.length, 1)
    // console.log(str.length, "str len: ", str, buf.readInt16BE(1))
    buf.write(str, 3, "utf8")
    return buf;
}

function gen(obj, protocol = false) {
    if (typeof obj != "object")
        throw new Error("Must be Object");

    let cache = new Map();
    const [keys, values] = getObjectKeysAndValues(obj)
    let serk;
    if (!protocol) {
        serk = serKeys(keys)
    }

    let length = 0;
    for (const key of keys) {
        let buf;
        switch (typeof obj[key]) {
            case "number":
                buf = seNumber(obj[key])
                length += buf.length;
                cache.set(key, buf)
                break;
            case "string":
                buf = seString(obj[key])
                length += buf.length;
                cache.set(key, buf)
                break;
            case "boolean":
                // just a number UINT8(1 - true, 0 - false)
                break;
            case "object":
                break;
            default:
                break;
        }
    }

    const dataBuf = Buffer.allocUnsafe(length)
    // console.log("data length: ", length)
    // dataBuf.writeInt32BE(length)
    let writer = 0;
    for (const key of keys) {

        /**
         * @type {Buffer}
         */
        const b = cache.get(key)
        if (b) {
            b.copy(dataBuf, writer, 0)
            writer += b.length;
            // cache.delete(key)
        }


    }

    const finalBuffer = protocol ? dataBuf : Buffer.concat([serk, dataBuf])
    cache = undefined;
    return finalBuffer;

}


/**
 * 
 * @param {Buffer} buf 
 */
function unserData(buf) {
    let reader = 0;
    let data = []

    while (reader < buf.length) {
        const _t = buf.readInt8(reader)
        // const typeofdata = DATATOTYPES[_t]
        // console.log("type: ", typeofdata)
        reader++;
        // it's a number    1: "numF",
        // 2: "numI8",
        // 3: "numI16",
        // 4: "numI32",
        switch (_t) {
            case 1:
                data.push(buf.readFloatBE(reader))
                reader += 4;

                break;
            case 2:
                data.push(buf.readInt8(reader))
                reader++;
                break;
            case 3:
                data.push(buf.readInt16BE(reader))
                reader += 2;
                break;
            case 4:
                data.push(buf.readInt32BE(reader))
                reader += 4;
                break;
            case 5:
                const strlen = buf.readInt16BE(reader)
                reader += 2;
                // console.log("strlen",strlen)
                data.push(buf.subarray(reader, reader + strlen).toString("utf-8"))
                reader += strlen;
                // buf.write(str, 2, "utf8")
                break;
            default:
                break;
        }



    }

    return data;
}

/**
 * 
 * @param {Buffer} buf 
 */
function ungen(buf, protocol = false) { // prob should have called it parse
    let d;
    if (!protocol) { // direct object to binary no protocol
        const keysLen = buf.readInt16BE(0)
        const keys = buf.subarray(0, keysLen)
        // console.log(keys)
        deserKeys(keys)
        const data = buf.subarray(keysLen)
        d = unserData(data)
        // console.log(d)

    } else {
        d = unserData(buf)
    }

    return d


}

let samples = { "JSON": [], "TEMU": [] }
function J() {
    let start = process.hrtime.bigint();
    const str = JSON.stringify(obj)
    // console.log(str)
    // console.log(JSON.parse(str))
    let end = process.hrtime.bigint();
    samples["JSON"].push((end - start) / 1000000n)

}

function T() {
    let start = process.hrtime.bigint();
    const b = gen(obj, true)
    // console.log(b)
    ungen(b)
    let end = process.hrtime.bigint();
    samples["TEMU"].push((end - start) / 1000000n)
}
// equal(deserKeys(gen(obj)), 6)
let WARMUP = 100_000
let sample = 100;
for (let i = 0; i < WARMUP; i++) {
}

for (let i = 0; i < sample; i++) {
    J();
}

for (let i = 0; i < WARMUP; i++) {
}

for (let i = 0; i < sample; i++) {
    T();
}

function toNumberArray(bigints) {
    return bigints.map(b => Number(b)); // ms values as Numbers
}

function median(arr) {
    if (arr.length === 0) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    if (s.length % 2 === 0) return (s[mid - 1] + s[mid]) / 2;
    return s[mid];
}

function stddev(arr, mean) {
    if (arr.length === 0) return 0;
    const v = arr.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / arr.length;
    return Math.sqrt(v);
}

function aggregate(bigints) {
    const arr = toNumberArray(bigints);
    if (arr.length === 0) return { count: 0, min: 0, max: 0, mean: 0, median: 0, stddev: 0 };
    const count = arr.length;
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const sum = arr.reduce((a, b) => a + b, 0);
    const mean = sum / count;
    const med = median(arr);
    const sd = stddev(arr, mean);
    return { count, min, max, mean, median: med, stddev: sd };
}

function formatNumber(n) {
    return (Math.round(n * 1000) / 1000).toFixed(3);
}

function asciiTable(rows) {
    // rows: array of arrays [label, count, min, max, mean, median, stddev]
    const headers = ["Name", "Count", "Min(ms)", "Max(ms)", "Mean(ms)", "Median(ms)", "StdDev(ms)"];
    const cols = headers.length;
    const table = [headers].concat(rows);
    const colWidths = new Array(cols).fill(0);
    for (let r = 0; r < table.length; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = String(table[r][c]);
            colWidths[c] = Math.max(colWidths[c], cell.length);
        }
    }
    const pad = (s, w) => s + " ".repeat(w - s.length);
    const sep = colWidths.map(w => "-".repeat(w)).join("-+-");
    let out = "";
    // header
    out += headers.map((h, i) => pad(h, colWidths[i])).join(" | ") + "\n";
    out += sep + "\n";
    // rows
    for (let r = 0; r < rows.length; r++) {
        const line = rows[r].map((cell, i) => pad(String(cell), colWidths[i])).join(" | ");
        out += line + "\n";
    }
    return out;
}

const aggJSON = aggregate(samples["JSON"]);
const aggTEMU = aggregate(samples["TEMU"]);

const rows = [
    [
        "JSON",
        aggJSON.count,
        formatNumber(aggJSON.min),
        formatNumber(aggJSON.max),
        formatNumber(aggJSON.mean),
        formatNumber(aggJSON.median),
        formatNumber(aggJSON.stddev)
    ],
    [
        "TEMU",
        aggTEMU.count,
        formatNumber(aggTEMU.min),
        formatNumber(aggTEMU.max),
        formatNumber(aggTEMU.mean),
        formatNumber(aggTEMU.median),
        formatNumber(aggTEMU.stddev)
    ]
];

console.log("\nExecution time comparison (milliseconds):\n");
console.log(asciiTable(rows));


// writeFileSync("./obj.json", JSON.stringify(obj))
// writeFileSync("./obj.bin", gen(obj), { encoding: "binary" })

const b = gen(obj, true)
const c = gen(obj)
console.log(b)
console.log(c)
console.log(ungen(b, true))
console.log(ungen(c))
/**
 * <Buffer 02 1a 04 00 00 3e 80 04 00 00 80 e8 05 00 05 77 6f 72 6c 64 05 00 14 61 20 6c 6f 6e 67 20 73 74 72 69 6e 67 20 6c 6f 77 6b 65 79>
<Buffer 00 2b 03 61 67 65 09 72 61 6e 64 4e 75 6d 31 36 09 72 61 6e 64 4e 75 6d 33 32 05 68 65 6c 6c 6f 0a 74 68 69 73 69 73 61 73 74 72 02 1a 04 00 00 3e 80 ... 36 more bytes>
 */

writeFileSync("./obj2.bin", gen(obj, true), { encoding: "binary" })

const f = ["obj.json", "obj.bin", "obj2.bin"]
f.forEach((f) => {
    const fd = openSync(f)
    console.log(f, fstatSync(fd).size, " kb")
    closeSync(fd)
})



// basics objs

function makeTestObject(numKeys = 10, strLen = 32) {
    const obj = {};
    const alpha = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < numKeys; i++) {
        const key = `k${i}`;
        // alternate number / string
        if (i % 2 === 0) {
            // every 3rd numeric is a float
            if (i % 3 === 0) obj[key] = i + 0.5;
            else obj[key] = i;
        } else {
            // deterministic string of requested length
            let s = "";
            for (let j = 0; j < strLen; j++) s += alpha[(i + j) % alpha.length];
            obj[key] = s;
        }
    }
    return obj;
}


function expectedFromObject(obj) {
    const keys = Object.keys(obj);
    const out = [];
    for (const k of keys) {
        const v = obj[k];
        if (typeof v === "number" || typeof v === "string") out.push(v);
        // booleans/objects/arrays not part of current parser output in this codebase
    }
    return out;
}

function prepareParserTestBuffers(cases) {
    return cases.map((c) => {
        const obj = makeTestObject(c.numKeys, c.strLen);
        const buf = gen(obj, true); // produce protocol buffer (we are testing parser only)
        const expected = expectedFromObject(obj);
        const label = `k${c.numKeys}_s${c.strLen}`;
        return { label, obj, buf, expected };
    });
}


/**
 * Run parser-only tests on prepared buffers.
 * - warmup: number of warmup parse calls (not measured)
 * - iterations: number of measured iterations per buffer
 * Prints an ASCII table of aggregated parse times.
 */
function runParserTests(buffers, { warmup = 100, iterations = 500 } = {}) {
    if (!Array.isArray(buffers) || buffers.length === 0) {
        console.log("No buffers provided for tests");
        return;
    }

    // Pre-warm gen (not needed since we only parse), but warmup parser
    for (const b of buffers) {
        for (let i = 0; i < warmup; i++) {
            ungen(b.buf, true);
        }
    }

    // Collect samples per label
    const samples = {};
    const verifyResults = {}; // track parse verification success
    for (const b of buffers) samples[b.label] = [];

    for (const b of buffers) {
        const label = b.label;
        verifyResults[label] = { total: 0, ok: 0, failed: 0 };

        for (let i = 0; i < iterations; i++) {
            const t0 = process.hrtime.bigint();
            const parsed = ungen(b.buf, true); // parser-only
            const t1 = process.hrtime.bigint();
            // ms as Number
            const ms = Number(t1 - t0) / 1e6;
            samples[label].push(ms);

            // Verify parsed equals expected (simple deep equality via JSON string)
            verifyResults[label].total++;
            try {
                if (JSON.stringify(parsed) === JSON.stringify(b.expected)) verifyResults[label].ok++;
                else verifyResults[label].failed++;
            } catch (e) {
                verifyResults[label].failed++;
            }
        }
    }

    // Aggregate & print results
    const rows = [];
    for (const label of Object.keys(samples)) {
        const agg = aggregate(samples[label].map(x => BigInt(Math.round(x * 1000)))); // aggregate expects ms BigInt in micro->we convert below
        // Note: aggregate was written for ms BigInt earlier; we converted to micro-based BigInt - convert back:
        const count = agg.count;
        const min = agg.min / 1000;
        const max = agg.max / 1000;
        const mean = agg.mean / 1000;
        const median = agg.median / 1000;
        const stddev = agg.stddev / 1000;

        rows.push([
            label,
            count,
            formatNumber(min),
            formatNumber(max),
            formatNumber(mean),
            formatNumber(median),
            formatNumber(stddev)
        ]);
    }

    console.log("\nParser-only execution time comparison (milliseconds):\n");
    console.log(asciiTable(rows));

    // Print verification summary
    console.log("\nParser verification summary:");
    for (const label of Object.keys(verifyResults)) {
        const v = verifyResults[label];
        console.log(`${label}: ${v.ok}/${v.total} ok, ${v.failed} failed`);
    }
}


// Define test cases with variety of sizes
const testCases = [
    { numKeys: 1, strLen: 8 },      // tiny
    { numKeys: 5, strLen: 32 },     // small
    { numKeys: 20, strLen: 128 },   // medium
    { numKeys: 100, strLen: 512 },  // large-ish
];

// Prepare buffers (serialization step, not included in parse timing)
const testBuffers = prepareParserTestBuffers(testCases);

// Run tests (adjust iterations if you want fewer/more)
runParserTests(testBuffers, { warmup: 50, iterations: 200 });