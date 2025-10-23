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

// Читання JSONL файлу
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
  
  // Фільтруємо тільки якщо параметр max_mpg існує
  if (queryParams.max_mpg) {
    const maxMpg = parseFloat(queryParams.max_mpg);
    // Перевіряємо чи існує поле mpg у об'єкта
    filtered = filtered.filter(car => {
      return car.mpg !== undefined && car.mpg < maxMpg;
    });
  }
  
  return filtered;
}

// Формування XML з даних (гнучка версія)
function buildXML(cars, showCylinders) {
  const carsData = cars.map(car => {
    const carObj = {};
    
    // Додаємо поля тільки якщо вони існують
    // Згідно варіанту 5: model, cyl (опціонально), mpg
    
    if (car.model !== undefined) {
      carObj.model = car.model;
    }
    
    if (showCylinders && car.cyl !== undefined) {
      carObj.cyl = car.cyl;
    }
    
    if (car.mpg !== undefined) {
      carObj.mpg = car.mpg;
    }
    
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
  await checkFileExists(options.input);
  
  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = url.parse(req.url, true);
      const queryParams = parsedUrl.query;
      
      // Читаємо файл при кожному запиті
      const cars = await readJSONLFile(options.input);
      
      // Фільтруємо дані
      const filteredCars = filterCars(cars, queryParams);
      
      // Перевіряємо чи показувати cylinders
      const showCylinders = queryParams.cylinders === 'true';
      
      // Генеруємо XML
      const xmlResponse = buildXML(filteredCars, showCylinders);
      
      // Відправляємо відповідь
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      res.end(xmlResponse);
      
      console.log(`Request processed: ${req.url}`);
    } catch (error) {
      console.error('Error processing request:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
  });
  
  server.listen(options.port, options.host, () => {
    console.log(`Сервер запущено: http://${options.host}:${options.port}`);
    console.log(`Читання даних з: ${options.input}`);
  });
}

startServer();