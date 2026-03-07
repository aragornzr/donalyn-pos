#!/bin/bash
set -e

echo "Deploying AWS Backend for ZeePOS..."

# 1. Zip the lambda
cd aws-lambda
zip function.zip salesUpload.js

# 2. Setup IAM Role for Lambda
ROLE_NAME="ZeePOS-Sales-Lambda-Role"
echo "Creating IAM Role: $ROLE_NAME"

cat > trust-policy.json << 'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

# Create role (ignore if exists)
aws iam create-role --role-name $ROLE_NAME --assume-role-policy-document file://trust-policy.json > /dev/null 2>&1 || true

# Attach basic execution
aws iam attach-role-policy --role-name $ROLE_NAME --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

# Create inline policy for DynamoDB
cat > ddb-policy.json << 'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:GetItem"
      ],
      "Resource": "*"
    }
  ]
}
EOF

aws iam put-role-policy --role-name $ROLE_NAME --policy-name ZeePOSDynamoDBAccess --policy-document file://ddb-policy.json

# Wait for role to propagate
echo "Waiting 10s for IAM role propagation..."
sleep 10

ROLE_ARN=$(aws iam get-role --role-name $ROLE_NAME --query 'Role.Arn' --output text)

# 3. Create or update Lambda function
FUNCTION_NAME="ZeePOS-SalesUpload"
echo "Creating/Updating Lambda: $FUNCTION_NAME"

aws lambda create-function --function-name $FUNCTION_NAME \
  --runtime nodejs18.x \
  --role $ROLE_ARN \
  --handler salesUpload.handler \
  --zip-file fileb://function.zip \
  --environment Variables="{DYNAMODB_TABLE=ZeePOS-Sales}" > /dev/null 2>&1 || \
aws lambda update-function-code --function-name $FUNCTION_NAME \
  --zip-file fileb://function.zip > /dev/null 2>&1

# 4. Create HTTP API created?
API_NAME="ZeePOS-Sales-API"

# Check if exists
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='$API_NAME'].ApiId | [0]" --output text)

if [ "$API_ID" == "None" ] || [ -z "$API_ID" ]; then
  echo "Creating HTTP API: $API_NAME"
  API_ID=$(aws apigatewayv2 create-api --name "$API_NAME" --protocol-type HTTP --query 'ApiId' --output text)
else
  echo "HTTP API already exists: $API_ID"
fi

# Create Integration
INTEGRATION_URI=$(aws lambda get-function --function-name $FUNCTION_NAME --query 'Configuration.FunctionArn' --output text)
echo "Lambda ARN: $INTEGRATION_URI"

INTEGRATION_ID=$(aws apigatewayv2 create-integration \
  --api-id $API_ID \
  --integration-type AWS_PROXY \
  --integration-uri $INTEGRATION_URI \
  --payload-format-version 2.0 \
  --query 'IntegrationId' --output text)

# Create Route
# First check if route exists
ROUTE_EXISTS=$(aws apigatewayv2 get-routes --api-id $API_ID --query "Items[?RouteKey=='POST /sales'].RouteId | [0]" --output text)
if [ "$ROUTE_EXISTS" == "None" ] || [ -z "$ROUTE_EXISTS" ]; then
  aws apigatewayv2 create-route --api-id $API_ID --route-key "POST /sales" --target "integrations/$INTEGRATION_ID" > /dev/null
fi

ROUTE_OPTIONS_EXISTS=$(aws apigatewayv2 get-routes --api-id $API_ID --query "Items[?RouteKey=='OPTIONS /sales'].RouteId | [0]" --output text)
if [ "$ROUTE_OPTIONS_EXISTS" == "None" ] || [ -z "$ROUTE_OPTIONS_EXISTS" ]; then
  aws apigatewayv2 create-route --api-id $API_ID --route-key "OPTIONS /sales" --target "integrations/$INTEGRATION_ID" > /dev/null
fi

# Grant API Gateway permission to invoke lambda
aws lambda add-permission \
  --function-name $FUNCTION_NAME \
  --statement-id apigateway-invoke-allow-$API_ID \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:${AWS_REGION:-us-east-1}:$(aws sts get-caller-identity --query Account --output text):$API_ID/*" > /dev/null 2>&1 || true

# Deploy stage
aws apigatewayv2 create-stage --api-id $API_ID --stage-name '$default' --auto-deploy > /dev/null 2>&1 || true

# Fetch API Endpoint
API_ENDPOINT=$(aws apigatewayv2 get-api --api-id $API_ID --query 'ApiEndpoint' --output text)
FULL_URL="$API_ENDPOINT/sales"

echo ""
echo "=========================================="
echo "Deployment Complete!"
echo "API URL: $FULL_URL"
echo "=========================================="

echo "$FULL_URL" > ../api_url.txt
