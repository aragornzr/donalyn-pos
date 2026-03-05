// AWS Lambda function for ZeePOS sales data upload
// Deploy this to AWS Lambda and connect it to API Gateway
// 
// Setup instructions:
// 1. Create a Lambda function in AWS Console (Node.js 18.x or later)
// 2. Paste this code as the handler
// 3. Set environment variable: S3_BUCKET = donalynrpos
// 4. Give the Lambda's IAM role permission to write to S3 (s3:PutObject on arn:aws:s3:::donalynrpos/*)
// 5. Create an API Gateway (HTTP API) with a POST route (e.g. /sales)
// 6. Attach a Cognito authorizer using your User Pool
// 7. Set the EXPO_PUBLIC_AWS_API_URL env var in your app to the API Gateway URL

const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const s3 = new S3Client({ region: process.env.AWS_REGION });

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
        const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;

        if (!body || !body.id || !body.userEmail || !body.date) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: 'Missing required fields: id, userEmail, date' }),
            };
        }

        const bucket = process.env.S3_BUCKET;
        if (!bucket) {
            return {
                statusCode: 500,
                headers,
                body: JSON.stringify({ error: 'S3_BUCKET environment variable not set' }),
            };
        }

        const key = `sales/${body.userEmail}/${body.date}/${body.id}.json`;

        await s3.send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: JSON.stringify(body, null, 2),
            ContentType: 'application/json',
        }));

        console.log('Sales record uploaded:', key);

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ success: true, message: 'Sales data uploaded successfully', key }),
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
