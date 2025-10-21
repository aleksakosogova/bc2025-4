const { program } = require('commander');
const http = require('http');
const fs = require('fs').promises;
const { XMLBuilder } = require('fast-xml-parser');
const url = require('url');

// Налаштування параметрів командного рядка
program
  .requiredOption('-i, --input <path>', 'шлях до файлу для читання')
  .requiredOption('-h, --host <address>', 'адреса сервера')
  .requiredOption('-p, --port <number>', 'порт сервера', parseInt);

program.parse(process.argv);

const options = program.opts();

// Перевірка наявності всіх параметрів
if (!options.input || !options.host || !options.port) {
  console.error('Missing required parameters');
  process.exit(1);
}

// Перевірка існування файлу
async function checkFileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    console.error('Cannot find input file');
    process.exit(1);
  }
}

// Читання JSONL файлу (кожен рядок — окремий JSON)
async function readJSONLFile(filePath) {
  try {
    const data = await fs.readFile(filePath, 'utf8');
    const lines = data.trim().split('\n');
    return lines.map(line => JSON.parse(line));
  } catch (error) {
    console.error('Error reading file:', error.message);
    process.exit(1);
  }
}

// Фільтрація даних відповідно до параметрів URL
function filterCars(cars, queryParams) {
  let filtered = [...cars];

  if (queryParams.max_mpg) {
    const maxMpg = parseFloat(queryParams.max_mpg);
    filtered = filtered.filter(car => car.mpg < maxMpg);
  }

  return filtered;
}

// Формування XML з даних
function buildXML(cars, showCylinders) {
  const carsData = cars.map(car => {
    const carObj = { model: car.model };

    if (showCylinders) {
      carObj.cyl = car.cyl;
    }

    carObj.mpg = car.mpg;
    return carObj;
  });

  const builder = new XMLBuilder({
    format: true,
    indentBy: '  ',
    ignoreAttributes: false
  });

  return builder.build({ cars: { car: carsData } });
}

// Створення HTTP сервера
async function startServer() {
  try {
    await checkFileExists(options.input);
  } catch {
    return;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = url.parse(req.url, true);
      const queryParams = parsedUrl.query;

      const cars = await readJSONLFile(options.input);
      const filteredCars = filterCars(cars, queryParams);
      const showCylinders = queryParams.cylinders === 'true';

      const xmlResponse = buildXML(filteredCars, showCylinders);

      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      res.end(xmlResponse);

      console.log(`✅ Request processed: ${req.url}`);
    } catch (error) {
      console.error('❌ Error processing request:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
  });

  server.listen(options.port, options.host, () => {
    console.log(`🚀 Сервер запущено: http://${options.host}:${options.port}`);
    console.log(`📂 Читання даних з: ${options.input}`);
  });
}

startServer();
