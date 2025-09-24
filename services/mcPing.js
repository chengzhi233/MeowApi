// services/mcPing.js
const net = require('net');

function packVarInt(value) {
  let out = Buffer.alloc(0);
  do {
    let temp = value & 0b01111111;
    value >>>= 7;
    if (value !== 0) temp |= 0b10000000;
    out = Buffer.concat([out, Buffer.from([temp])]);
  } while (value !== 0);
  return out;
}

function packString(str) {
  const buf = Buffer.from(str, 'utf8');
  return Buffer.concat([packVarInt(buf.length), buf]);
}

function makePacket(packetId, data) {
  const idBuf = packVarInt(packetId);
  const lenBuf = packVarInt(idBuf.length + data.length);
  return Buffer.concat([lenBuf, idBuf, data]);
}

function readVarInt(buf, offset = 0) {
  let num = 0;
  let bytes = 0;
  let byte = 0;
  do {
    if (offset + bytes >= buf.length) throw new Error('VarInt 数据不足');
    byte = buf.readUInt8(offset + bytes);
    num |= (byte & 0x7F) << (7 * bytes);
    bytes++;
    if (bytes > 5) throw new Error('VarInt 数据过长');
  } while (byte & 0x80);
  return { value: num, size: bytes };
}

function pingMinecraft(host, port = 25565, protocolVersion = 763) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    client.setTimeout(5000);

    let buffer = Buffer.alloc(0);
    let stage = 'status';
    let sendTime = 0;
    let result = {};

    client.connect(port, host, () => {
      const handshakeData = Buffer.concat([
        packVarInt(protocolVersion),
        packString(host),
        Buffer.from([port >> 8, port & 0xFF]),
        packVarInt(1)
      ]);
      client.write(makePacket(0x00, handshakeData));
      client.write(makePacket(0x00, Buffer.alloc(0)));
    });

    client.on('data', data => {
      buffer = Buffer.concat([buffer, data]);

      try {
        const lengthField = readVarInt(buffer, 0);
        if (buffer.length < lengthField.value + lengthField.size) return;

        const packetIdField = readVarInt(buffer, lengthField.size);

        if (stage === 'status') {
          if (packetIdField.value !== 0x00) {
            reject(new Error(`收到意外的包 ID: ${packetIdField.value}`));
            client.destroy();
            return;
          }
          const strLenField = readVarInt(buffer, lengthField.size + packetIdField.size);
          const jsonStart = lengthField.size + packetIdField.size + strLenField.size;
          const jsonString = buffer.slice(jsonStart, jsonStart + strLenField.value).toString('utf8');
          buffer = buffer.slice(jsonStart + strLenField.value);

          result.serverInfo = JSON.parse(jsonString);
          stage = 'ping';

          sendTime = Date.now();
          const payload = Buffer.alloc(8);
          payload.writeBigInt64BE(BigInt(sendTime));
          client.write(makePacket(0x01, payload));
          return;
        }

        if (stage === 'ping') {
          if (packetIdField.value !== 0x01) {
            reject(new Error(`Pong 包 ID 错误: ${packetIdField.value}`));
            client.destroy();
            return;
          }
          const time = buffer.readBigInt64BE(lengthField.size + packetIdField.size);
          result.latency = Date.now() - Number(time);
          client.destroy();
          resolve(result);
        }
      } catch (err) {
        reject(err);
        client.destroy();
      }
    });

    client.on('timeout', () => {
      reject(new Error('连接超时'));
      client.destroy();
    });

    client.on('error', err => {
      reject(err);
    });
  });
}

module.exports = { pingMinecraft };
