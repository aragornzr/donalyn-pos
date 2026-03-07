// AWS Lambda function for ZeePOS sales data upload
// Deploy this to AWS Lambda and connect it to API Gateway
// 
// Setup instructions:
// 1. Create a Lambda function in AWS Console (Node.js 18.x or later)
// 2. Paste this code as the handler
// 3. Set environment variable: DYNAMODB_TABLE = ZeePOS-Sales
// 4. Give the Lambda's IAM role permission to write to DynamoDB (dynamodb:PutItem on arn:aws:dynamodb:REGION:ACCOUNT:table/ZeePOS-Sales)
// 5. Create an API Gateway (HTTP API) with a POST route (e.g. /sales)
// 6. Attach a Cognito authorizer using your User Pool
// 7. Set the EXPO_PUBLIC_AWS_API_URL env var in your app to the API Gateway URL

const { DynamoDBClient, CreateTableCommand } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({ region: process.env.AWS_REGION });
const docClient = DynamoDBDocumentClient.from(client);

exports.handler = async (event) => {
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Content-Type': 'application/json',
    };

    // Handle CORS preflight
    if (event.requestContext?.http?.method === 'OPTIONS' || event.httpMethod === 'OPTIONS') {
        return { statusCode: 200, headers, body: '' };
    }

    try {
        // Enforce Authorization header fallback check
        const authHeader = event.headers?.authorization || event.headers?.Authorization;
        if (!authHeader) {
            return {
                statusCode: 401,
                headers,
                body: JSON.stringify({ error: 'Unauthorized: Missing Authorization header. Ensure API Gateway Authorizer is configured.' }),
            };
        }

        const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;

        if (!body || !body.transaction_id || !body.store_id || !body.date) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: 'Missing required fields: transaction_id, store_id, date' }),
            };
        }

        const tableName = process.env.DYNAMODB_TABLE;
        if (!tableName) {
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({ error: 'DYNAMODB_TABLE environment variable not set' }),
            };
        }

        // Schema Sanitization: Only allow known fields into DynamoDB to prevent injection
        const sanitizedItem = {
            transaction_id: String(body.transaction_id),
            store_id: String(body.store_id),
            date: String(body.date),
            product: body.product ? String(body.product) : undefined,
            price: typeof body.price === 'number' ? body.price : Number(body.price) || 0,
            time: body.time ? String(body.time) : undefined,
            admin_input: body.admin_input ? String(body.admin_input) : undefined,
            syncedAt: body.syncedAt ? String(body.syncedAt) : new Date().toISOString(),
            status: body.status ? String(body.status) : undefined,
            paymentMethod: body.paymentMethod ? String(body.paymentMethod) : undefined,
        };

        try {
            await docClient.send(new PutCommand({
                TableName: tableName,
                Item: sanitizedItem,
            }));
        } catch (err) {
            if (err.name === 'ResourceNotFoundException') {
                console.log(`Table ${tableName} not found. Initiating creation...`);
                await client.send(new CreateTableCommand({
                    TableName: tableName,
                    AttributeDefinitions: [{ AttributeName: 'transaction_id', AttributeType: 'S' }],
                    KeySchema: [{ AttributeName: 'transaction_id', KeyType: 'HASH' }],
                    BillingMode: 'PAY_PER_REQUEST'
                }));

                return {
                    statusCode: 202,
                    headers,
                    body: JSON.stringify({
                        error: 'Database table was missing and is being created right now. Please retry in about 15-30 seconds.'
                    }),
                };
            }
            throw err;
        }

        console.log('Sales record uploaded to DynamoDB:', body.transaction_id);

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ success: true, message: 'Sales data uploaded successfully', id: body.transaction_id }),
        };
    } catch (error) {
        console.error('Upload error:', error);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Failed to upload sales data', details: error.message }),
        };
    }
};
