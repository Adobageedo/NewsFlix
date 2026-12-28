#!/bin/bash

#You need to run this script with sudo

# Function to check if Docker is installed
check_docker() {
    if ! command -v docker &> /dev/null; then
        echo "Docker not found. Installing Docker..."
        install_docker
    else
        echo "Docker is already installed."
    fi
}

# Function to install Docker
install_docker() {
    # Update package index
    sudo apt update

    # Install necessary packages
    sudo apt install -y apt-transport-https ca-certificates curl gnupg lsb-release

    # Add Docker’s official GPG key
    curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

    # Set up the Docker repository
    echo "deb [arch=amd64 signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/debian $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

    # Update package index again
    sudo apt update

    # Install Docker Engine
    sudo apt install -y docker-ce docker-ce-cli containerd.io

    # Start Docker and enable it to start on boot
    sudo systemctl start docker
    sudo systemctl enable docker
}

# Function to set up and run Qdrant
setup_qdrant() {
    # Define variables
    IMAGE_NAME="qdrant/qdrant:latest"
    CONTAINER_NAME="qdrant"
    PORT="6333"
    VOLUME_NAME="qdrant_data"

    # Pull the latest Qdrant image
    echo "Pulling Qdrant Docker image..."
    docker pull $IMAGE_NAME

    # Stop and remove any existing container with the same name
    if [ "$(docker ps -q -f name=$CONTAINER_NAME)" ]; then
        echo "Stopping and removing existing Qdrant container..."
        docker stop $CONTAINER_NAME
        docker rm $CONTAINER_NAME
    fi

    # Remove any existing volume with the same name
    if [ "$(docker volume ls -q -f name=$VOLUME_NAME)" ]; then
        echo "Removing existing Qdrant volume..."
        docker volume rm $VOLUME_NAME
    fi

    # Run Qdrant in a new container
    echo "Starting Qdrant container..."
    docker run -d \
        --name $CONTAINER_NAME \
        -p $PORT:6333 \
        -v $VOLUME_NAME:/qdrant/storage \
        -e QDRANT_LOG_LEVEL=info \
        $IMAGE_NAME

    # Check if the container is running
    if [ "$(docker ps -q -f name=$CONTAINER_NAME)" ]; then
        echo "Qdrant is up and running on port $PORT."
    else
        echo "Failed to start Qdrant."
    fi
}

# Execute functions
check_docker
setup_qdrant

# To stop qdrant :docker stop qdrant
# To start qdrant :docker start qdrant
