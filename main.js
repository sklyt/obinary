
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
    !Number.isInteger(num)
}



function seNumber(num) {
    let buf
    if (isFloat(num)) {
        buf = Buffer.allocUnsafe(5)
        buf.writeInt8(TYPES.numF, 0)
        buf.writeFloatBE(num, 1)
        return buf;

    }

    let typeofnum = num < 255 ? "8" : num > 255 && num < 16000 ? "16" : "32"
    buf = Buffer.allocUnsafe(typeofnum == "8" ? 2 : typeofnum == "16" ? 3 : 5);

    switch (typeofnum) {
        case "8":
            buf.writeInt8(TYPES.numI8, 0)
            buf.writeInt8(num, 1)
            break;
        case "16":
            buf.writeInt8(TYPES.numI16, 0)
            buf.writeInt16BE(num, 1)
        case "32":
            buf.writeInt8(TYPES.numI32, 0)
            buf.writeInt32BE(num, 1)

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

    const cache = new Map();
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
            cache.delete(key)
        }


    }

    const finalBuffer = protocol ? dataBuf : Buffer.concat([serk, dataBuf])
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
        const typeofdata = DATATOTYPES[_t]
        // console.log("type: ", typeofdata)
        reader++;
        if (_t <= 4) {
            // it's a number    1: "numF",
            // 2: "numI8",
            // 3: "numI16",
            // 4: "numI32",
            switch (typeofdata) {
                case "numF":
                    data.push(buf.readFloatBE(reader))
                    reader += 4;

                    break;
                case "numI8":
                    data.push(buf.readInt8(reader))
                    reader++;
                    break;
                case "numI16":
                    data.push[buf.readInt16BE(reader)]
                    reader += 2;
                    break;
                case "numI32":
                    data.push(buf.readInt32BE(reader))
                    reader += 4;
                    break;
                default:
                    break;
            }
        } else {
            // other types
            //    5: "string",
            // 6: "array",
            if (_t == 5) {
                const strlen = buf.readInt16BE(reader)
                reader += 2;
                // console.log("strlen",strlen)
                data.push(buf.subarray(reader, reader + strlen).toString("utf-8"))
                reader += strlen;
                // buf.write(str, 2, "utf8")

            } else if (_t == 6) {
                // array
            } else {
                // object
            }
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

console.log("milliseconds: ",samples)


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
f.forEach((f)=> {
    const fd = openSync(f)
    console.log(f,  fstatSync(fd).size, " kb")
    closeSync(fd)
})

