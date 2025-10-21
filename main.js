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

// Читання JSONL файлу (кожен рядок - окремий JSON)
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

  // Фільтр за max_mpg
  if (queryParams.max_mpg) {
    const maxMpg = parseFloat(queryParams.max_mpg);
    filtered = filtered.filter(car => car.mpg < maxMpg);
  }

  return filtered;
}

// Формування XML з даних
function buildXML(cars, showCylinders) {
  const carsData = cars.map(car => {
    const carObj = {
      model: car.model,
      mpg: car.mpg
    };

    if (showCylinders) {
      carObj.cyl = car.cyl;
    }

    return carObj;
  });

  const builder = new XMLBuilder({
    format: true,
    indentBy: '  ',
    ignoreAttributes: false
  });

  const xmlData = {
    cars: {
      car: carsData
    }
  };

  return builder.build(xmlData);
}

// Створення HTTP сервера
async function startServer() {
  await checkFileExists(options.input);

  const server = http.createServer(async (req, res) => {
    try {
      // Парсинг URL та query параметрів
      const parsedUrl = url.parse(req.url, true);
      const queryParams = parsedUrl.query;

      // Читання даних з файлу
      const cars = await readJSONLFile(options.input);

      // Фільтрація даних
      const filteredCars = filterCars(cars, queryParams);

      // Визначення чи показувати кількість циліндрів
      const showCylinders = queryParams.cylinders === 'true';

      // Формування XML
      const xmlResponse = buildXML(filteredCars, showCylinders);

      // Відправка відповіді
      res.writeHead(200, {
        'Content-Type': 'application/xml; charset=utf-8'
      });
      res.end(xmlResponse);

      console.log(`Request processed: ${req.url}`);
    } catch (error) {
      console.error('Error processing request:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
  });

  server.listen(options.port, options.host, () => {
    console.log(`Server running at http://${options.host}:${options.port}/`);
    console.log(`Reading data from: ${options.input}`);
  });
}

startServer();