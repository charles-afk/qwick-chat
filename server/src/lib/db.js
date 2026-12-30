import mysql from 'mysql2';
import { secrets } from './secrets.js';

const pool = mysql.createPool({
	connectionLimit: 10,
	host:  secrets.DB_HOST,
	user: secrets.DB_USER,
	password: secrets.DB_PASS,
	database: secrets.DB_NAME
});

const query = async (sql, binding) => {
	return new Promise((resolve, reject) => {
		pool.query(sql, binding, (err, result, fields) => {
			if (err) reject(err);
			resolve(result);
		});
	});
};

export { query };