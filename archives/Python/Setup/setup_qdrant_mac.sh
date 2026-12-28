#!/bin/bash

# You need to run this script with sudo (only for some parts)

# Function to check if Docker is installed
check_docker() {
    if ! command -v docker &> /dev/null; then
        echo "Docker not found. Installing Docker..."
        install_docker
    else
        echo "Docker is already installed."
    fi
}

# Function to install Docker on macOS
install_docker() {
    echo "Installing Docker using Homebrew..."

    # Install Docker
    brew install --cask docker

    # Start Docker.app
    open -a Docker

    echo "Waiting for Docker to be ready..."
    while ! docker info &>/dev/null; do
        sleep 3
    done

    echo "Docker is now running."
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

# To stop Qdrant: docker stop qdrant
# To start Qdrant: docker start qdrant